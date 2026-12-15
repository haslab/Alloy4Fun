import { initializeAlloyEditor } from '/imports/editor/EditorInitializer'

Template.textEditor.onRendered(function () {
    this.editor = initializeAlloyEditor(this.find('#editor'))
    textEditor = this.editor
})

Template.textEditor.onDestroyed(function () {
    if (this.editor) this.editor.destroy()
})
