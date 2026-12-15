import { Template } from 'meteor/templating'
import { currentAppearance, toggleAppearance } from '../../../imports/ui/appearance'

Template.appearanceSwitch.helpers({
    action: () => `Switch to ${currentAppearance() === 'dark' ? 'light' : 'dark'} mode`,
    iconName: () => currentAppearance() === 'dark' ? 'sun' : 'moon'
})

Template.appearanceSwitch.events({
    'click button': toggleAppearance
})
