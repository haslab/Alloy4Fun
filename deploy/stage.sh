#!/bin/bash
# Isolated staging on Linux; dedicated runtimes, ports and database copy.
# Usage: ./stage.sh setup | db | restore /absolute/dump.gz | up | status | down
set -euo pipefail
umask 077

S=$(cd "$(dirname "$0")" && pwd -P)
NODE=${STAGE_NODE:-$S/node/bin/node}
NPM=${STAGE_NPM:-$S/node/bin/npm}
JAVA=${STAGE_JAVA:-$S/java17/bin/java}
MONGO=${STAGE_MONGO:-mongo}
RESTORE=${STAGE_MONGORESTORE:-mongorestore}
MONGO_PORT=3301
API_PORT=4101
STATS_API_PORT=4102
APP_PORT=3200

die() { echo "ERROR: $*" >&2; exit 1; }
listening() { ss -ltnH | awk '{print $4}' | grep -E "[:.]$1$" >/dev/null; }
mongo_stage() { "$MONGO" --quiet --host 127.0.0.1 --port "$MONGO_PORT" "$@"; }
check_mongo() {
  local actual
  actual=$(mongo_stage admin --eval 'db.adminCommand({getCmdLineOpts:1}).parsed.storage.dbPath')
  [ "$actual" = "$S/db" ] || die "port $MONGO_PORT is not using this staging database"
}
check_runtime() {
  [ -x "$NODE" ] && [ -x "$NPM" ] || die "install the staging Node runtime first"
  [ -x "$JAVA" ] || die "install the staging Java 17 runtime first"
  [ "$("$NODE" --version)" = "$(cat "$S/bundle/.node_version.txt")" ] || die "Node must match bundle/.node_version.txt exactly"
  "$JAVA" -version 2>&1 | grep -q 'version "17\.' || die "STAGE_JAVA must be Java 17"
}
start_db() {
  for port in "$MONGO_PORT" "$API_PORT" "$STATS_API_PORT" "$APP_PORT"; do
    listening "$port" && die "port $port is occupied; use status/down first"
  done
  "$S/mongod" --bind_ip 127.0.0.1 --port "$MONGO_PORT" --dbpath "$S/db" --oplogSize 8 --replSet meteor --noauth \
    --fork --logpath "$S/logs/mongod.log"
  for _ in $(seq 1 30); do
    mongo_stage admin --eval 'db.version()' >/dev/null 2>&1 && break
    sleep 1
  done
  check_mongo
  mongo_stage admin --eval "if(!db.isMaster().setName){printjson(rs.initiate({_id:'meteor',members:[{_id:0,host:'127.0.0.1:$MONGO_PORT'}]}))}"
  for _ in $(seq 1 30); do
    [ "$(mongo_stage admin --eval 'db.isMaster().ismaster')" = "true" ] && return 0
    sleep 1
  done
  die "staging MongoDB did not become primary"
}
wait_http() {
  local port=$1 path=$2 code
  for _ in $(seq 1 60); do
    code=$(curl --max-time 2 -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/$path" || true)
    case "$code" in 200|405) return 0;; esac
    sleep 1
  done
  die "port $port did not become ready; inspect $S/logs and run stage.sh down"
}
stop_process() {
  local name=$1 pid cwd
  [ -f "$S/$name.pid" ] || return 0
  pid=$(cat "$S/$name.pid")
  case "$pid" in ''|*[!0-9]*) die "invalid $name PID";; esac
  [ "$pid" -gt 1 ] || die "invalid $name PID"
  kill -0 "$pid" 2>/dev/null || return 0
  cwd=$(readlink "/proc/$pid/cwd")
  # Meteor's generated main.js changes cwd to programs/server before booting.
  case "$cwd" in "$S"|"$S/bundle"|"$S/bundle/programs/server") ;; *) die "refusing to stop non-staging process $pid ($cwd)";; esac
  kill "$pid"
  for _ in $(seq 1 30); do
    kill -0 "$pid" 2>/dev/null || return 0
    sleep 1
  done
  die "$name did not stop; inspect PID $pid manually"
}

[ "$(basename "$S")" = "a4f-stage" ] || die "place this script in a dedicated a4f-stage directory"
for command in ss "$MONGO"; do
  command -v "$command" >/dev/null || die "required command missing: $command"
done
for item in db logs bundle settings.json; do
  [ ! -L "$S/$item" ] || die "staging $item must not be a symlink"
done
case "${1:-}" in
setup)
  [ -x "$S/mongod" ] || die "copy the existing MongoDB 4.0.2 binary here first"
  [ ! -e "$S/bundle" ] || die "bundle exists; use a fresh staging directory for another build"
  [ -f "$S/meteor.tar.gz" ] || die "copy meteor.tar.gz here first"
  mkdir -p "$S/db" "$S/logs"
  tar -xzf "$S/meteor.tar.gz" -C "$S"
  check_runtime
  # Meteor's generated manifest can add rebuild tools absent from its shrinkwrap.
  # Follow the bundle README: npm install, not npm ci (app source still uses ci).
  (cd "$S/bundle/programs/server" && PATH="$(dirname "$NODE"):$PATH" "$NPM" install --omit=dev --cache "$S/npm-cache")
  if [ ! -f "$S/settings.json" ]; then
    printf '%s\n' '{ "env": { "API_URL": "http://127.0.0.1:4101", "STATS_API_URL": "http://127.0.0.1:4102", "MAX_INSTANCES": 10 }, "public": { "QUESTIONNAIRE_URL": "https://example.org/questionnaire" } }' > "$S/settings.json"
  fi
  echo "Setup complete. Run db, restore a database copy, down, then up."
  ;;
db)
  start_db
  ;;
restore)
  [ -f "${2:-}" ] || die "usage: stage.sh restore /absolute/path/to/dump.gz"
  check_mongo
  for port in "$API_PORT" "$STATS_API_PORT" "$APP_PORT"; do
    listening "$port" && die "restore only with the staging app and APIs stopped"
  done
  [ "$(mongo_stage meteor --eval 'db.getCollectionNames().filter(function(n){return n.indexOf("system.")!==0}).length')" = "0" ] || die "restore requires an empty staging database; existing data will not be overwritten"
  "$RESTORE" --host 127.0.0.1 --port "$MONGO_PORT" --gzip --archive="$2" --nsInclude='meteor.*'
  ;;
up)
  check_runtime
  for file in alloy-web-api.jar alloy4fun-stats-api.jar settings.json; do
    [ -f "$S/$file" ] || die "missing $file"
  done
  start_db
  (cd "$S"; nohup "$JAVA" -Dquarkus.http.host=127.0.0.1 -Dquarkus.http.port="$API_PORT" -jar alloy-web-api.jar \
    > "$S/logs/api.log" 2>&1 & echo $! > "$S/api.pid")
  (cd "$S"; nohup "$JAVA" -Dquarkus.http.host=127.0.0.1 -Dalloy4fun.mongo.host=127.0.0.1 \
    -Dalloy4fun.mongo.port="$MONGO_PORT" -Dalloy4fun.stats.maxage=600000 \
    -Dalloy4fun.mongo.db=meteor -Dquarkus.http.port="$STATS_API_PORT" -jar alloy4fun-stats-api.jar \
    > "$S/logs/stats-api.log" 2>&1 & echo $! > "$S/stats-api.pid")
  wait_http "$API_PORT" getInstances
  wait_http "$STATS_API_PORT" getStats
  (cd "$S/bundle"; MONGO_URL="mongodb://127.0.0.1:$MONGO_PORT/meteor?replicaSet=meteor" \
    MONGO_OPLOG_URL="mongodb://127.0.0.1:$MONGO_PORT/local?replicaSet=meteor" \
    ROOT_URL="http://localhost:$APP_PORT" BIND_IP=127.0.0.1 PORT="$APP_PORT" METEOR_SETTINGS="$(cat "$S/settings.json")" \
    nohup "$NODE" main.js > "$S/logs/app.log" 2>&1 & echo $! > "$S/app.pid")
  wait_http "$APP_PORT" ''
  "$S/stage.sh" status
  ;;
status)
  for port in "$MONGO_PORT" "$API_PORT" "$STATS_API_PORT" "$APP_PORT"; do
    if listening "$port"; then echo "$port: listening"; else echo "$port: stopped"; fi
  done
  if listening "$MONGO_PORT"; then
    check_mongo
    mongo_stage meteor --eval 'print("Model docs: "+db.Model.count()); print("Instance docs: "+db.Instance.count())'
  fi
  ;;
down)
  stop_process app
  stop_process api
  stop_process stats-api
  if listening "$MONGO_PORT"; then
    check_mongo
    # This isolated replica set has no secondary to elect during step-down.
    # force bypasses that requirement; MongoDB still performs its shutdown.
    # The shell may exit nonzero when the server closes the connection.
    mongo_stage admin --eval 'db.shutdownServer({force: true})' || true
    for _ in $(seq 1 30); do
      listening "$MONGO_PORT" || exit 0
      sleep 1
    done
    die "staging MongoDB did not stop"
  fi
  ;;
*) echo "usage: $0 setup|db|restore /absolute/dump.gz|up|status|down"; exit 1;;
esac
