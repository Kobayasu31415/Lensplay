import {swatches} from "./swatches.js"
import { EditorView, lineNumbers, highlightActiveLine, keymap, drawSelection, highlightActiveLineGutter, highlightSpecialChars } from '@codemirror/view'
import { EditorState, Prec } from '@codemirror/state'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import { syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput } from '@codemirror/language'
import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap } from '@codemirror/autocomplete'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { tags as t } from '@lezer/highlight'

const colors = HighlightStyle.define([
  { tag: t.comment, color: '#87938b' },
  { tag: [t.keyword, t.modifier, t.controlKeyword], color: '#d5a4ff' },
  { tag: [t.name, t.variableName], color: '#badbff' },
  { tag: [t.propertyName, t.attributeName], color: '#85cbfd' },
  { tag: [t.string, t.regexp], color: '#b8e891' },
  { tag: [t.number, t.bool, t.null], color: '#ffb684' },
  { tag: [t.operator, t.punctuation], color: '#d2d1db' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className], color: '#f8d98a' },
  { tag: t.definition(t.variableName), color: '#f2f1f6' },
])
const faceKeys = 'id points center eyes leftEye rightEye nose mouth forehead chin width height eyeDistance angle yaw pitch expressions mouthOpen blinkLeft blinkRight smile mirrored'
const props = {
  face: faceKeys,
  ctx: 'fillStyle fillRect fillText strokeStyle lineWidth beginPath moveTo lineTo arc ellipse arcTo quadraticCurveTo bezierCurveTo closePath fill stroke save restore rotate translate scale transform drawImage getImageData putImageData globalAlpha globalCompositeOperation filter font textAlign shadowBlur shadowColor',
  topology: 'edges triangles oval lips innerLips leftEye rightEye leftBrow rightBrow leftIris rightIris',
}
function suggestions(context) {
  const key = context.matchBefore(/(?:face|ctx|topology)\.\w*/)
  const word = context.matchBefore(/\w*/)
  if (!key && (!word || (!context.explicit && word.text.length < 2))) return null
  const list = key ? props[key.text.split('.')[0]] : 'face faces isFirst individual ctx t W H state mesh topology filter camera onFace Math Path2D'
  return {from: key ? key.from + key.text.indexOf('.') + 1 : word.from, options: list.split(' ').map(label => ({label, type: key ? 'property' : 'variable'})) }
}
export function makeEditor(parent, onEdit, onPosition, run) {
  const extensions = [
    EditorView.contentAttributes.of({'aria-label':'フィルターコード', 'aria-multiline':'true', spellcheck:'false'}),
    swatches, lineNumbers(), history(), drawSelection(), highlightActiveLine(), highlightActiveLineGutter(),
    highlightSpecialChars(), indentOnInput(), bracketMatching(), closeBrackets(), javascript(),
    syntaxHighlighting(colors), highlightSelectionMatches(), EditorView.lineWrapping,
    EditorView.theme({}, {dark:true}),
    autocompletion({override:[suggestions]}),
    Prec.highest(keymap.of([{key:'Mod-Enter', run:()=>{ run(); return true }}])),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, ...searchKeymap, indentWithTab]),
    EditorView.updateListener.of(update => {
      if (update.docChanged) onEdit(update.state.doc.toString())
      if (update.docChanged || update.selectionSet) {
        const pos = update.state.selection.main.head
        const line = update.state.doc.lineAt(pos)
        onPosition(line.number, pos - line.from + 1)
      }
    })
  ]
  const view = new EditorView({parent, extensions})
  return {
    set(value) {
      view.setState(EditorState.create({doc:value,extensions}))
      view.scrollDOM.scrollTop=0
      onPosition(1,1)
    },
    focus(all=false) {
      view.focus()
      if (all) view.dispatch({selection:{anchor:0,head:view.state.doc.length}})
    },
    go(line) {
      view.focus()
      const target = view.state.doc.line(Math.min(Math.max(line, 1),view.state.doc.lines))
      view.dispatch({selection:{anchor:target.from,head:target.to}, scrollIntoView:true})
    },
    get value() { return view.state.doc.toString() }
  }
}
