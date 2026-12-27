import {
  CircleHelp, BookOpen, Pin, Video, ChevronDown, Maximize, Minimize, ScanFace, FlipVertical2,
  Eye, EyeOff, Sparkles, ChevronLeft, ChevronRight, Plus, CodeXml, Pencil, Braces,
  Ellipsis, Copy, CopyPlus, FolderOpen, Download, RotateCcw, Trash2, CircleAlert,
  ArrowUpRight, Play, X, Check, CircleCheck, VideoOff, Camera, Dot, TriangleAlert,
  CircleDashed, Clipboard, createElement, Layers2, Link2, ScanSearch, CheckCheck, Users, CircleOff, Tags
} from 'lucide'

const icons = {
  help:CircleHelp,group:Users,off:CircleOff,labels:Tags,inspect:ScanSearch, link:Link2, book:BookOpen, pin:Pin, video:Video, down:ChevronDown, expand:Maximize, collapse:Minimize, face:ScanFace,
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

// One set of outline glyphs for the filter strip. The large preview shows color.
const outlines = {
  cat: '<path d="M4 19Q2 12 4 4Q9 5 12.8 11.5A17 17 0 0 1 19.2 11.5Q23 5 28 4Q30 12 28 19M10 20L4 18M10 23L4 25M22 20L28 18M22 23L28 25M13 22Q14 24.5 16 22Q18 24.5 19 22"/><path d="M15 19H17L16 20Z"/>',
  glasses: '<path d="M2 11Q7.5 9 13.5 11.5C14.5 24 2 24.5 2 11ZM30 11Q24.5 9 18.5 11.5C17.5 24 30 24.5 30 11ZM13.6 13Q16 11 18.4 13"/><path d="M5.8 15.5L7.6 13.7M22 15.5L23.8 13.7"/>',
  mesh: '<path d="M16 2L9 4L5 10L6 19L10 25L14 29H18L22 25L26 19L27 10L23 4Z M5 10L12 8L16 2L20 8L27 10 M6 19L11 15L5 10 M26 19L21 15L27 10 M11 15L12 8L16 13L20 8L21 15 M6 19L14 20L11 15L16 13L21 15L18 20L26 19 M14 20H18L16 13ZM10 25L14 20L16 24L18 20L22 25 M14 29L16 24L18 29" stroke-width="1.22"/>',
  cyber: '<path d="M2 10H30L28.5 18L25 21H20L16 17L12 21H7L3.5 18Z M6 14H26M21 17.5H24"/>',
  blush: '<path d="M15 27Q0 17 4 11C6 7 11 7 15 12C19 7 24 8 25.5 12Q28 18 15 27ZM25 2V8M22 5H28"/>',
  sprout: '<path d="M16 28V19C16 9 21 5 29 4C29 13 24 18 16 18ZM16 21C8 21 4 17 3 10Q16 10 16 21Z"/>',
  custom: '<path d="M10 9L3 16L10 23M22 9L29 16L22 23M19 5L13 27"/>'
}
export function sticker(id) {
  const box=document.createElement('div')
  box.className='sticker'
  box.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+(outlines[id]||outlines.custom)+'</svg>'
  return box
}
