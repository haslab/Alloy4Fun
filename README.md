<h1 align="center">Alloy4fun</h1>

Web application for editing, sharing and interpreting [Alloy](http://alloytools.org/) models in your browser, in real time.

Alloy4Fun is live at http://alloy4fun.inesctec.pt, and you can get started with these [examples](https://github.com/haslab/Alloy4Fun/wiki/Examples).

**ABOUT:** Alloy4Fun is being developed using:
 * [Meteor](https://www.meteor.com/) framework which is a full-stack JavaScript platform for developing modern web and mobile applications.
 * [Quarkus](https://quarkus.io/) hosts the generic Alloy Web API and A4F's statistics service.
 * The [Alloy visualizer](https://github.com/haslab/alloy-a4f-visualizer) displays instances and traces, and the [CodeMirror language package](https://github.com/nmacedo/alloy-codemirror-highlighting) provides editor syntax highlighting and indentation.

Use the sun/moon button in the page header to switch the editor and instance
visualizer between light and dark. The preference is saved in your browser and
does not change the theme stored with a shared model.

# Contributing and Development Guidelines
You can contribute by looking at the [issues](issues/) section.

The runtime consists of four processes:

| Process | Development port | Responsibility |
|---|---|---|
| Meteor | 3000 | Web application and persistence |
| MongoDB | 3001 | Local database, normally started by Meteor |
| Alloy Web API | 4001 | Validation, solving sessions, enumeration, projection |
| A4F Stats API | 4002 | A4F-specific statistics, reading the same database |

## Local development

The app is pinned to **Meteor 3.5.4** in [`.meteor/release`](meteor/.meteor/release)
and uses Meteor's bundled Node 24. Install the Meteor CLI and Java 17, then
install application dependencies:

```sh
cd meteor
meteor npm install
meteor run --settings settings.json --port 3000
```

This starts the application at <http://localhost:3000> and normally starts its
local MongoDB on port 3001. Do not set `MONGO_URL` unless intentionally using an
external database. The `npm start` convenience script instead selects an
external MongoDB on port 27017; it does not use Meteor's local database.

Start the [Alloy API](https://github.com/haslab/alloy-a4f-api) and
[statistics service](api-quarkus/README.md) in separate terminals. The
[`settings.json`](meteor/settings.json) points to ports 4001 and 4002 and
supplies `env.MAX_INSTANCES`; pass it when launching Meteor.

## APIs

The [Alloy API](https://github.com/haslab/alloy-a4f-api) handles solving and
instance enumeration. The [A4F statistics service](api-quarkus/README.md)
provides `/getStats`.

## Database
With Meteor-managed local MongoDB, development data is stored under
`meteor/.meteor/local/db/`. External/staging/production databases use their own
configured data directories.

# Testing
Unit tests run on both client and server using Meteor Mocha. The client runner
uses Playwright's Chromium.

From `meteor/`, install the locked dependencies and browser, then run the tests
on a separate port so an existing development server can remain running:

```sh
meteor npm ci
meteor npx playwright install chromium
meteor npm test -- --port 3050 --settings settings.json
```

For server-only diagnostics, prefix the test command with `TEST_CLIENT=0`.
This skips client coverage.

## Attribution

The application bundles [Font Awesome icons](LICENSES/FontAwesome-NOTICE.md).

# Datasets
  * [Data](https://github.com/haslab/Alloy4Fun/wiki/EM-19-10) from the 19/29 formal methods course at Universidade do Minho (as reported in the ABZ'20 submission).

# Team
Alloy4fun has been developed by [INESC TEC](http://inesctec.pt) with members from:
 * [HASLab](https://haslab.uminho.pt)
 * [Universidade do Minho](https://www.uminho.pt/)
 * [Universidade do Porto](https://fe.up.pt/)
