import classie from 'classie'
import { iconMarkup } from '../../../imports/ui/icons'
import 'qtip2/src/core.css'
import { Tracker } from 'meteor/tracker'
import { getCommandsFromCode } from '../../../lib/editor/text'
import { shareModel, shareInstance } from '../../lib/editor/genUrl'
import { executeModel, nextInstance, prevInstance } from '../../lib/editor/executeModel'
import { downloadTree } from '../../lib/editor/downloadTree'
import { copyToClipboard } from '../../lib/editor/clipboard'
import { cmdChanged, isUnsatInstance,
    storeInstances,
    disableExec } from '../../lib/editor/state'
import { initGraphViewer, setVisualizerAppearance, updateGraph } from '../../lib/visualizer/graphManipulationImpl'
import { clearEditorMarks } from '../../lib/editor/feedback'

const appearanceStorageKey = 'alloy4fun.editor.appearance'

function updateAppearanceButton(instance, appearance) {
    instance.editorAppearance = appearance
    const action = `Switch to ${appearance === 'dark' ? 'light' : 'dark'} mode`
    const button = instance.find('#editor-appearance')
    button.setAttribute('aria-label', action)
    button.title = action
    button.innerHTML = iconMarkup(appearance === 'dark' ? 'sun' : 'moon')
}

Template.alloyEditor.helpers({
    /**
     * Whether the execute command button is enabled, if the model has not
     * been updated and the selected command has not been changed.
     */
    execEnabled() {
        const commands = Session.get('commands')
        const running = Session.get('is_running')
        const enab = !running && Session.get('model-updated') && commands.length > 0 && (!Session.get('frozen-message') || (!Session.get('unsat') && !Session.get('timeout')))
        return enab ? '' : 'disabled'
    },

    /**
     * Whether the next instance button should be enabled, if the current
     * instance is not the last and the model has not been updated.
     */
    nextInstEnabled() {
        const instanceIndex = Session.get('currentInstance')
        const maxInstanceNumber = Session.get('maxInstance')
        const enab = !Session.get('frozen-message') && !Session.get('model-updated') && instanceIndex !== maxInstanceNumber
        return enab ? '' : 'disabled'
    },

    /**
     * Whether the previous instance button should be enabled, if the current
     * instance is not the first and the model has not been updated.
     */
    prevInstEnabled() {
        const instanceIndex = Session.get('currentInstance')
        const enab = !Session.get('frozen-message') && !Session.get('model-updated') && instanceIndex !== 0
        return enab ? '' : 'disabled'
    },

    /**
     * Whether to enable the sharing of models, when the model has not been
     * already shared and the model is not empty.
     */
    shareModelEnabled() {
        const enab = !Session.get('model-shared')
        return enab ? '' : 'disabled'
    },

    /**
     * Whether to show model links, when the model has been shared and the
     * model is not empty.
     */
    showModelLinks() {
        const enab = Session.get('model-shared')
        return enab
    },

    showShareButtons() {
        const enab = !Session.get('frozen-message')
        return enab
    },

    executeLabel() {
        return Session.get('frozen-message')?"Test specification":"Execute"
    },

    nextEnabled() {
        const enab = (Session.get('unsat') || Session.get('timeout')) && Session.get('frozen-next')
        return enab ? '' : 'disabled'   
    },

    showNext() {
        return Session.get('frozen-message')
    },
    /**
     * Whether to enable the downloading of the derivation tree, if currently
     * on a shared private link.
     */
    downloadTreeEnabled() {
        const enab = Session.get('from_private')
        return enab ? '' : 'disabled'
    },

    /**
     * Whether to enable the sharing of instances, when the instance has not
     * been already shared and is not showing a static shared instance.
     */
    shareInstEnabled() {
        const enab = !Session.get('frozen-message') && !Session.get('inst-shared') && !Session.get('from-instance')
        return enab ? '' : 'disabled'
    },

    /**
     * Whether to show instance links, when the instance has been shared.
     */
    showInstanceLinks() {
        const enab = Session.get('inst-shared')
        return enab
    },

    /**
     * Whether instance elements should be shown. They will be shown when
     * there are instances stored, unless there is a single instance that is
     * unsat, or when coming from a shared instance. If maxInstance == 0 also
     * shows, used to initialize the process.
     */
    showInstance() {
        const m = Session.get('maxInstance')
        const s = Session.get('from-instance')
        return (s || m > 0 || (m > 0 && (m !== 1 || !isUnsatInstance(0)))) ? '' : 'hidden'
    },


    showFrozen() {
        return Session.get('frozen-message') ? '' : 'hidden'
    },


    /**
     * The list of commands, including those hidden inherited.
     */
    getCommands() {
        const commands = Session.get('commands')
        return commands || []
    },

    /**
     * Whether to show the command combobox, if there is more than one defined.
     */
    showCommands() {
        const commands = Session.get('commands')
        return commands ? commands.length > 1 : false
    },

    /**
     * Whether the model inherits secrets from the root of the derivation,
     * and has not override them with local secrets.
     */
    inheritsSecrets() {
        const cmds = Session.get('hidden_commands')
        const inherits = cmds ? cmds.length > 0 : false
        const hasLocal = Session.get('local-secrets')

        return inherits && !hasLocal
    },

    isRunning() {
        return Session.get('is_running')
    },

    /**
     * Whether the model has local secrets defined.
     */
    hasLocalSecrets() {
        return Session.get('local-secrets')
    },

    /**
     * The logging messages to be presented.
     */
    frozenmsgs() {
        messages = Session.get('frozen-message')
        if (messages == "") {
            return []
        } else if (Array.isArray(messages) && Array.isArray(classes)) {
            return messages.map((msg, i) => ({ message: msg, class: 'log-warning' }))
        } else {
            return [{ message: messages, class: 'log-warning' }]
        }
    },

    logs() {
        messages = Session.get('log-message')
        classes = Session.get('log-class')
        if (messages == "") {
            return []
        } else if (Array.isArray(messages) && Array.isArray(classes)) {
            if(messages.length !== classes.length) {
                console.error("Arrays must be of same length")
                return []
            } else {
                return messages.map((msg, i) => ({ message: msg, class: classes[i] }))
            }
        } else {
            return [{ message: messages, class: classes }]
        }
    },

    nextShape() {
        return Session.get('frozen-next') ? 'arrow-right' : 'times'
    },


    /**
     * The current private model sharing URL.
     */
    privateModelURL() {
        const id = Session.get('private-model-url')
        return `${window.location.origin}/${id}`
    },

    /**
     * The current public model sharing URL.
     */
    publicModelURL() {
        const id = Session.get('public-model-url')
        return `${window.location.origin}/${id}`
    },

    /**
     * The current instance sharing URL.
     */
    instanceURL() {
        const id = Session.get('inst-url')
        return `${window.location.origin}/${id}`
    }
})

Template.alloyEditor.events({
    'click #editor-appearance'(event, instance) {
        const appearance = instance.editorAppearance === 'dark' ? 'light' : 'dark'
        textEditor.setAppearance(appearance)
        setVisualizerAppearance(appearance)
        updateAppearanceButton(instance, appearance)
        try {
            localStorage.setItem(appearanceStorageKey, appearance)
        } catch (_) {
            // An unavailable preference store must not prevent editing.
        }
    },
    keydown(e) {
        if (e.ctrlKey && e.key === 'e') {
            $('#exec > button').trigger('click')
        }

        clearEditorMarks()
    },
    'click #exec > button': executeModel,
    'click #skip > button'() {
        Router.go("/"+Session.get('frozen-next'))
        Meteor.clearTimeout(timer)
        Session.clear()
    },
    'change .command-selection > select'() {
        cmdChanged()
    },
    'click #genUrl > button': shareModel,
    'click #prev > button': prevInstance,
    'click #next > button': nextInstance,
    'click #genInstanceUrl > button': shareInstance,
    'click #downloadTree > button': downloadTree,
    'click #statistics > button'(linkId) {
        Router.go("/stats/"+Router.current().params._id)
    },
    'click .clipboardbutton'(evt) {
        copyToClipboard(evt)
    }
})

Template.alloyEditor.onRendered(function () {

    let appearance = 'dark'
    try {
        if (localStorage.getItem(appearanceStorageKey) === 'light') appearance = 'light'
    } catch (_) {
        // Storage may be disabled; appearance still works for this mount.
    }
    textEditor.setAppearance(appearance)
    setVisualizerAppearance(appearance)
    updateAppearanceButton(this, appearance)

    window.onbeforeunload = function () {return false;}

    Session.set('model-updated', false)
    Session.set('inst-updated', false)
    Session.set('inst-shared', false)
    Session.set('currentInstance', 0)
    Session.set('maxInstance', -1)
    Session.set('commands', [])
    Session.set('local-secrets', false)
    Session.set('model-shared', false)
    Session.set('from-instance', false)
    Session.set('instances', [])
    Session.set('visualizer-preferences', undefined)

    // The route's publication may become ready before its document is present
    // in Minimongo. Wait reactively for the actual document before initializing
    // a shared model/instance; onRendered itself only runs once.
    const template = this
    if (textEditor) {
        const initialRoute = Router.current()
        if (!initialRoute || !initialRoute.data) Session.set('from_private', undefined)
        let modelLoaded = false
        template.autorun((computation) => {
            const route = Router.current()
            const model = route && route.data && route.data()
            if (modelLoaded || !model || !model._id || !route.data) return
            modelLoaded = true
            computation.stop()
            Tracker.nonreactive(() => loadRouteModel(model, template))
        })
    } else { // else, a new model
        Session.set('from_private', undefined)
    }
    // add click effects to buttons
    buttonsEffects()

    if (Session.get("frozen-message"))
        timer = Meteor.setTimeout(disableExec, 5*60*1000)
})

function loadRouteModel(model, template) {
        // save the loaded model id for later derivations
        Session.set('last_id', model.model_id)
        // whether the followed link was private
        Session.set('from_private', model.from_private)
        // retrieved the inherited secret commands
        Session.set('hidden_commands', model.sec_commands)
        const cs = getCommandsFromCode(model.code)
        if (model.sec_commands) cs.concat(model.sec_commands)
        // register all available commands
        Session.set('commands', cs)

        // update the textEditor
        textEditor.setValue(model.code)

        Session.set('frozen-message',model.frozenmsg)
        Session.set('frozen-next',model.frozennxt)

        // retrieve the shared theme
        // Themes are model-owned; shared instances inherit their model theme.
        const themeData = model.theme
        if (themeData) Session.set('visualizer-preferences', themeData)

        if (model.instanceError) {
            Session.set('log-message', model.instanceError)
            Session.set('log-class', 'log-warning')
        } else if (model.instance) {

            Session.set('from-instance', true)
            // A shared instance is canonical JSON; the visualizer builds the
            // graph from it and owns the viewport and interactions.
            const sharedDocument = model.instance.document || model.instance.graph
            const sharedStates = sharedDocument && (sharedDocument.states || sharedDocument.instance)
            if (Array.isArray(sharedStates) && sharedStates[0] && sharedStates[0].types) {
                if (!model.frozenmsg)
                    Session.set('log-message', 'Static shared instance. Execute model to iterate.')
                Session.set('log-class', 'log-info')
                storeInstances([sharedDocument])
                // Let Blaze reveal the canvas before Cytoscape measures it.
                Tracker.afterFlush(() => {
                    if (!template.find('#instance')) return
                    initGraphViewer('instance')
                    updateGraph(sharedDocument, false, true)
                })
            } else {
                Session.set('log-message', 'This shared instance is unavailable in the current format.')
                Session.set('log-class', 'log-warning')
            }

        }
}

/**
 * Add effects to all buttons of the template.
 */
function buttonsEffects() {
    function mobilecheck() {
        let check = false;
        (function (a) {
            if (/(android|ipad|playbook|silk|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows (ce|phone)|xda|xiino/i.test(a)
                || /1207|6310|6590|3gso|4thp|50[1-6]i|770s|802s|a wa|abac|ac(er|oo|s\-)|ai(ko|rn)|al(av|ca|co)|amoi|an(ex|ny|yw)|aptu|ar(ch|go)|as(te|us)|attw|au(di|\-m|r |s )|avan|be(ck|ll|nq)|bi(lb|rd)|bl(ac|az)|br(e|v)w|bumb|bw\-(n|u)|c55\/|capi|ccwa|cdm\-|cell|chtm|cldc|cmd\-|co(mp|nd)|craw|da(it|ll|ng)|dbte|dc\-s|devi|dica|dmob|do(c|p)o|ds(12|\-d)|el(49|ai)|em(l2|ul)|er(ic|k0)|esl8|ez([4-7]0|os|wa|ze)|fetc|fly(\-|_)|g1 u|g560|gene|gf\-5|g\-mo|go(\.w|od)|gr(ad|un)|haie|hcit|hd\-(m|p|t)|hei\-|hi(pt|ta)|hp( i|ip)|hs\-c|ht(c(\-| |_|a|g|p|s|t)|tp)|hu(aw|tc)|i\-(20|go|ma)|i230|iac( |\-|\/)|ibro|idea|ig01|ikom|im1k|inno|ipaq|iris|ja(t|v)a|jbro|jemu|jigs|kddi|keji|kgt( |\/)|klon|kpt |kwc\-|kyo(c|k)|le(no|xi)|lg( g|\/(k|l|u)|50|54|\-[a-w])|libw|lynx|m1\-w|m3ga|m50\/|ma(te|ui|xo)|mc(01|21|ca)|m\-cr|me(rc|ri)|mi(o8|oa|ts)|mmef|mo(01|02|bi|de|do|t(\-| |o|v)|zz)|mt(50|p1|v )|mwbp|mywa|n10[0-2]|n20[2-3]|n30(0|2)|n50(0|2|5)|n7(0(0|1)|10)|ne((c|m)\-|on|tf|wf|wg|wt)|nok(6|i)|nzph|o2im|op(ti|wv)|oran|owg1|p800|pan(a|d|t)|pdxg|pg(13|\-([1-8]|c))|phil|pire|pl(ay|uc)|pn\-2|po(ck|rt|se)|prox|psio|pt\-g|qa\-a|qc(07|12|21|32|60|\-[2-7]|i\-)|qtek|r380|r600|raks|rim9|ro(ve|zo)|s55\/|sa(ge|ma|mm|ms|ny|va)|sc(01|h\-|oo|p\-)|sdk\/|se(c(\-|0|1)|47|mc|nd|ri)|sgh\-|shar|sie(\-|m)|sk\-0|sl(45|id)|sm(al|ar|b3|it|t5)|so(ft|ny)|sp(01|h\-|v\-|v )|sy(01|mb)|t2(18|50)|t6(00|10|18)|ta(gt|lk)|tcl\-|tdg\-|tel(i|m)|tim\-|t\-mo|to(pl|sh)|ts(70|m\-|m3|m5)|tx\-9|up(\.b|g1|si)|utst|v400|v750|veri|vi(rg|te)|vk(40|5[0-3]|\-v)|vm40|voda|vulc|vx(52|53|60|61|70|80|81|83|85|98)|w3c(\-| )|webc|whit|wi(g |nc|nw)|wmlb|wonu|x700|yas\-|your|zeto|zte\-/i.test(a.substr(0, 4))) {
                check = true
            }
        }(navigator.userAgent || navigator.vendor || window.opera))
        return check
    }

    const support = {
        animations: true
    }

    const animEndEventName = 'animationend'

    const onEndAnimation = function (el, callback) {
        const onEndCallbackFn = function (ev) {
            if (support.animations) {
                if (ev.target !== this) return
                this.removeEventListener(animEndEventName, onEndCallbackFn)
            }
            if (callback && typeof callback === 'function') {
                callback.call()
            }
        }
        if (support.animations) {
            el.addEventListener(animEndEventName, onEndCallbackFn)
        } else {
            onEndCallbackFn()
        }
    }

    const eventtype = mobilecheck() ? 'touchstart' : 'click';

    [].slice.call(document.querySelectorAll('.cbutton')).forEach((el) => {
        el.addEventListener(eventtype, () => {
            classie.add(el, 'cbutton--click')
            onEndAnimation(classie.has(el, 'cbutton--complex') ? el.querySelector('.cbutton__helper') : el, () => {
                classie.remove(el, 'cbutton--click')
            })
        })
    })
}
