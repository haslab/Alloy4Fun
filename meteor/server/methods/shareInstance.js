import { Instance } from '../../lib/collections/instance'
import { Model } from '../../lib/collections/model'

Meteor.methods({
    /**
     * Store a canonical JSON instance or trace document for sharing. The theme remains
      * on the parent model, so all its shared instances inherit that theme.
      *
      * @param {String} modelId the id of the model that originated the instance
      * @param {Number} command the index of the command that was executed
      * @param {Object} instance canonical JSON states/loop document
      * @param {Object} themeData existing sigSettings, relationSettings,
      *     generalSettings, and nodePositions model-theme data
      *
      * @return the id of the new instance
      */
    async storeInstance(modelId, command, instance, themeData) {
        await Model.updateAsync({ _id: modelId }, { $set: { theme: themeData } })
        return Instance.insertAsync({
            model_id: modelId,
            cmd_i: command,
            graph: instance,
            time: new Date().toLocaleString()
        })
    }
})
