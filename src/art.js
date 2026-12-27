import {
  BookOpen, Pin, Video, ChevronDown, Maximize, Minimize, ScanFace, FlipVertical2,
  Eye, EyeOff, Sparkles, ChevronLeft, ChevronRight, Plus, CodeXml, Pencil, Braces,
  Ellipsis, Copy, CopyPlus, FolderOpen, Download, RotateCcw, Trash2, CircleAlert,
  ArrowUpRight, Play, X, Check, CircleCheck, VideoOff, Camera, Dot, TriangleAlert,
  CircleDashed, Clipboard, createElement, Layers2, Link2, ScanSearch, CheckCheck, Users, CircleOff, Tags
} from 'lucide'

const icons = {
  group:Users,off:CircleOff,labels:Tags,inspect:ScanSearch, link:Link2, book:BookOpen, pin:Pin, video:Video, down:ChevronDown, expand:Maximize, collapse:Minimize, face:ScanFace,
  mirror:FlipVertical2, eye:Eye, eyeOff:EyeOff, filters:Layers2, left:ChevronLeft, right:ChevronRight,
  plus:Plus, code:CodeXml, edit:Pencil, braces:Braces, more:Ellipsis, copy:Copy, duplicate:CopyPlus,
  open:FolderOpen, save:Download, reset:RotateCcw, trash:Trash2, alert:CircleAlert, up:ArrowUpRight,
  play:Play, close:X, check:Check, success:CircleCheck, stop:VideoOff, photo:Camera, dot:Dot, warning:TriangleAlert,
  pending:CircleDashed, clipboard:Clipboard, spark:Sparkles, done:CheckCheck
}
export function icon(name) {return createElement(icons[name],{width:18,height:18,'stroke-width':1.8,'aria-hidden':true})}
export function setIcons(root=document) {
  root.querySelectorAll('i[data-icon]').forEach(el=>el.replaceWith(icon(el.dataset.icon)))
}

// Small bespoke vector stickers for the preset selector.
const art = {
  cat: ['#543541',`<g fill="#2a2230" stroke="#fff3fc" stroke-width="2.2" stroke-linejoin="round">
  <path d="M11 44Q6 26 11 9Q12 5 17 8Q30 15 37 32L28 31L30 34Q17 35 11 44Z"/>
  <path d="M65 44Q70 26 65 9Q64 5 59 8Q46 15 39 32L48 31L46 34Q59 35 65 44Z"/></g>
  <path fill="#ff90ad" d="M15 35Q12 24 15 14Q23 18 29 28Q22 27 15 35M61 35Q64 24 61 14Q53 18 47 28Q54 27 61 35"/>
  <path d="M31 41q3 6 7 0q4 6 7 0M25 41l-6-2m7 5-6 2m31-5 6-2m-7 5 6 2" fill="none" stroke="#ffe4ee" stroke-width="1.8" stroke-linecap="round"/>`],
  glasses: ['#42345c',`<defs><linearGradient id="sun" x2="0" y2="1"><stop stop-color="#6f4bc7"/><stop offset="1" stop-color="#ffb5ee"/></linearGradient></defs>
    <path d="M6 18Q19 13 34 19Q35 41 19 40Q6 39 6 18M70 18Q57 13 42 19Q41 41 57 40Q70 39 70 18M34 21Q38 18 42 21" fill="url(#sun)" stroke="#e7ceff" stroke-width="3.4" stroke-linejoin="round"/>
    <path d="M13 31L22 20H26L15 34ZM48 31L57 20H61L50 34Z" fill="#fff" opacity=".45"/>`],
  mesh: ['#234743',`<g stroke="#7ffed8" stroke-width="1" stroke-linejoin="round" fill="none">
    <path d="M38 3L26 5L19 14L20 27L25 40L34 48H42L51 40L56 27L57 14L50 5Z M38 3V32L32 33L38 35L44 33L38 22L32 33M26 5L30 14L38 3L46 14L50 5 M19 14L23 20L20 27L30 25L25 40L32 33L34 48L38 40L42 48L44 33L51 40L46 25L56 27L53 20L57 14 M19 14L30 14L38 22L46 14L57 14M30 14L23 20L30 25L38 22L46 25L53 20L46 14M20 27L32 33M44 33L56 27 M25 40L33 38L38 35L43 38L51 40M33 38L38 40L43 38 M30 14L38 12L46 14"/>
    <path d="M23 20L30 19L35 22L29 23Z M53 20L46 19L41 22L47 23Z" fill="#85ffd5"/></g>`],
  cyber:['#203b55',`<g fill="none" stroke="#65ebff" stroke-width="2"><path d="M5 16H71L67 32L62 37H43L38 32L33 37H14L9 32Z" fill="#0c263b"/><path d="M4 22V12H18M72 22V12H58M9 20H68" stroke-width="1.2"/></g>
    <path d="M16 34L21 22H24L20 34Z M23 34L28 22H29L25 34Z" fill="#ff7cae"/><path d="M49 33H61M51 29H63" stroke="#7aeefa" stroke-width="2"/>`],
  blush:['#5d303e',`<g fill="#ff477a" stroke="#ffe5ec" stroke-width="2.4" stroke-linejoin="round"><path d="M38 44C33 40 13 30 20 18Q26 8 38 19Q50 8 56 18C63 30 43 40 38 44Z"/>
  <path fill="#ff91b1" stroke-width="1.5" d="M16 20C-4 14 7 4 12 10C17 1 24 9 16 20Z M62 22C52 12 60 5 65 12C71 6 79 17 62 22Z"/></g><path d="M58 30Q59 38 65 38Q59 38 58 46Q57 38 51 38Q57 38 58 30M14 27Q15 33 20 33Q15 33 14 39Q13 33 8 33Q13 33 14 27" fill="#ffe7af"/>`],
  sprout:['#3e482b',`<g stroke="#e2ffd4" fill="#9fe457" stroke-width="2.4"><path d="M39 28Q19 37 12 14Q31 9 39 28M39 28Q40 8 63 7Q63 28 39 28M39 28Q46 35 41 46" stroke-linecap="round" stroke-linejoin="round"/></g><path d="M23 19L39 28L53 15" fill="none" stroke="#507832" stroke-width="1.8" stroke-linecap="round"/><path d="M15 28Q16 36 22 36Q16 36 15 44Q14 36 8 36Q14 36 15 28M61 30Q62 36 67 36Q62 36 61 42Q60 36 55 36Q60 36 61 30" fill="#ffe283"/>`]
}
export function sticker(id) {
  const box = document.createElement('div')
  box.className='sticker'
  const [color, paths] = art[id] || ['#3f4251', null]
  box.style.setProperty('--art',color)
  if(paths) box.innerHTML = '<svg viewBox="0 0 76 52" aria-hidden="true">'+paths+'</svg>'
  else box.append(icon('code'))
  return box
}
