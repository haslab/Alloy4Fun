package pt.haslab.alloy4fun;

import org.json.JSONObject;
import org.junit.jupiter.api.Test;
import pt.haslab.alloy4fun.datamodel.A4FDatabase;
import pt.haslab.alloy4fun.metrics.ModelStats;
import pt.haslab.alloy4fun.metrics.OnlineCatalog;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ModelStatsTest {
    private static final String MODEL = "module exercise\nsig A {}\nassert Challenge { some A }\ncheck Challenge";

    @Test
    void countsExecutionsInTheOriginalModelsDerivation() throws ReflectiveOperationException {
        A4FDatabase database = new A4FDatabase("root");
        database.addModel(model("root", "root").put("theme", new JSONObject()));
        database.addModel(execution("sat", "root", 1));
        database.addModel(execution("unsat", "root", 0));
        database.addModel(execution("unrelated", "other-root", 1));
        database.processRoot(false);

        ModelStats stats = new ModelStats("root", database);
        stats.processMetrics(OnlineCatalog.class.getMethods());

        assertEquals(List.of("Challenge"), database.challengeLabels());
        assertEquals(2.0, stats.scalarStats("Total executions"));
        assertEquals(2.0, stats.scalarStats("Challenge executions"));
        assertEquals(1.0, stats.scalarStats("Sat executions"));
        assertEquals(1.0, stats.scalarStats("Unsat executions"));
    }

    private static JSONObject model(String id, String root) {
        return new JSONObject().put("_id", id).put("original", root)
                .put("time", "2026-12-16 12:00:00").put("code", MODEL);
    }

    private static JSONObject execution(String id, String root, int sat) {
        return model(id, root).put("derivationOf", root).put("sat", sat)
                .put("cmd_n", "Challenge").put("cmd_i", 0).put("cmd_c", true);
    }
}
