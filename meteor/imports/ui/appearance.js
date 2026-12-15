import { ReactiveVar } from 'meteor/reactive-var'

// Keep the existing key so editor appearance preferences carry forward.
const storageKey = 'alloy4fun.editor.appearance'
const appearance = new ReactiveVar('dark')

function applyAppearance(mode) {
    document.documentElement.dataset.appearance = mode
    appearance.set(mode)
}

export function initializeAppearance() {
    let mode = 'dark'
    try {
        if (localStorage.getItem(storageKey) === 'light') mode = 'light'
    } catch (_) {
        // The switch still works when storage is unavailable.
    }
    applyAppearance(mode)
}

export function currentAppearance() {
    return appearance.get()
}

export function toggleAppearance() {
    const mode = currentAppearance() === 'dark' ? 'light' : 'dark'
    applyAppearance(mode)
    try {
        localStorage.setItem(storageKey, mode)
    } catch (_) {
        // Keep the new mode for the current page.
    }
}
