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
  { tag: t.comment, color: '#89938f' },
  { tag: [t.keyword, t.modifier, t.controlKeyword], color: '#c4b5ed' },
  { tag: [t.name, t.variableName], color: '#d6d9df' },
  { tag: [t.propertyName, t.attributeName], color: '#a8c6e6' },
  { tag: [t.string, t.regexp], color: '#b9d6b1' },
  { tag: [t.number, t.bool, t.null], color: '#e9b89c' },
  { tag: [t.operator, t.punctuation], color: '#d2d1db' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className], color: '#e3d6b1' },
  { tag: t.definition(t.variableName), color: '#f2f1f6' },
])
const faceKeys = 'id points center eyes leftEye rightEye nose mouth forehead chin width height eyeDistance angle yaw pitch expressions mouthOpen blinkLeft blinkRight smile mirrored'
const props = {
  face: faceKeys,
  parts: 'catEars catNose whiskers blush glasses bunnyEars star heart sparkle crown halo fall',
  ctx: 'fillStyle fillRect fillText strokeStyle lineWidth beginPath moveTo lineTo arc ellipse arcTo quadraticCurveTo bezierCurveTo closePath fill stroke save restore rotate translate scale transform drawImage getImageData putImageData globalAlpha globalCompositeOperation filter font textAlign shadowBlur shadowColor',
  topology: 'edges triangles oval lips innerLips leftEye rightEye leftBrow rightBrow leftIris rightIris',
}
function suggestions(context, room) {
  const key = context.matchBefore(room?/(?:face|ctx|topology|parts)\.\w*/:/(?:face|ctx|topology)\.\w*/)
  const word = context.matchBefore(/\w*/)
  if (!key && (!word || (!context.explicit && word.text.length < 2))) return null
  const list = key ? props[key.text.split('.')[0]] : 'face faces isFirst individual ctx t W H state mesh topology filter camera onFace Math Path2D'
  const visible=room?list.split(' ').filter(name=>!['camera','getImageData','putImageData','drawImage'].includes(name)):list.split(' ')
  if(room&&!key)visible.push('parts')
  if(room&&key?.text.startsWith('ctx.'))visible.push('sprite')
  return {from: key ? key.from + key.text.indexOf('.') + 1 : word.from, options: visible.map(label => ({label, type: key ? 'property' : 'variable'})) }
}
export function makeEditor(parent, onEdit, run, {room=false}={}) {
  const extensions = [
    EditorView.contentAttributes.of({'aria-label':'フィルターコード', 'aria-multiline':'true', spellcheck:'false'}),
    swatches, lineNumbers(), history(), drawSelection(), highlightActiveLine(), highlightActiveLineGutter(),
    highlightSpecialChars(), indentOnInput(), bracketMatching(), closeBrackets(), javascript(),
    syntaxHighlighting(colors), highlightSelectionMatches(), EditorView.lineWrapping,
    EditorView.theme({}, {dark:true}),
    autocompletion({override:[context=>suggestions(context,room)]}),
    Prec.highest(keymap.of([{key:'Mod-Enter', run:()=>{ run(); return true }}])),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, ...searchKeymap, indentWithTab]),
    EditorView.updateListener.of(update => {
      if (update.docChanged) onEdit(update.state.doc.toString())
    })
  ]
  const view = new EditorView({parent, extensions})
  return {
    set(value) {
      view.setState(EditorState.create({doc:value,extensions}))
      view.scrollDOM.scrollTop=0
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
