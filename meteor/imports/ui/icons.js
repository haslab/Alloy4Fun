import { Template } from 'meteor/templating'
import { iconDefinitions } from './iconDefinitions'

// Only trusted, pinned icon definitions are interpolated; no user-provided SVG.
export function iconMarkup(name, large = false) {
    const { viewBox, paths } = iconDefinitions[name]
    const className = large === true ? 'a4f-icon a4f-icon-large' : 'a4f-icon'
    return `<svg class="${className}" viewBox="${viewBox}" data-icon="${name}" aria-hidden="true" focusable="false">${paths.map(path => `<path d="${path}"/>`).join('')}</svg>`
}

Template.registerHelper('icon', iconMarkup)
