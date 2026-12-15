import { Meteor } from 'meteor/meteor'
import { postApi } from '../lib/api'

Meteor.methods({

    /**
      * Calculate statistics for the derivation rooted at the linked model's
      * original model.
      *
      * @param {String} id the document id
      * @return the respective model or instance
      */
    async getStats(linkId) {
        const link = await Link.findOneAsync(linkId)
        if (!link) throw new Meteor.Error('stats-link-not-found', 'The requested statistics link does not exist')
        const model = await Model.findOneAsync(link.model_id)
        if (!model) throw new Meteor.Error('stats-model-not-found', 'The model for this statistics link does not exist')

        try {
            const content = JSON.parse(await postApi('/getStats', { model: model.original }))
            return { stats: content }
        } catch (error) {
            const detail = error.response?.content || error.message
            throw new Meteor.Error('stats-api-failed', `Statistics could not be calculated: ${detail}`)
        }
    }
})
