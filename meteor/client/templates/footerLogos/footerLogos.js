import { Template } from 'meteor/templating'
import { currentAppearance } from '../../../imports/ui/appearance'

Template.footerLogos.helpers({
    logoUrl(filename) {
        return currentAppearance() === 'dark' ? `/logos/dark/${filename}` : `/${filename}`
    }
})
