import { Decoration, WidgetType, ViewPlugin, MatchDecorator } from '@codemirror/view'

class ColorChip extends WidgetType {
  constructor(hex) { super(); this.hex=hex }
  eq(other) {return this.hex===other.hex}
  toDOM(view) {
    const chip=document.createElement('input')
    chip.type='color'
    chip.className='colorChip'
    chip.value=this.hex
    chip.tabIndex=-1
    chip.setAttribute('aria-label','色を変更 '+this.hex)
    chip.title='クリックして色を変更'
    chip.onchange=()=>{
      if(!chip.isConnected)return
      const from=view.posAtDOM(chip)
      if(view.state.sliceDoc(from,from+7)!==this.hex)return
      view.dispatch({changes:{from,to:from+7,insert:chip.value}})
    }
    return chip
  }
}
const matcher = new MatchDecorator({
  regexp: /#[\da-fA-F]{6}\b/g,
  decorate: (add,from,to,m)=>add(from,from,Decoration.widget({side:-1,widget:new ColorChip(m[0])}))
})
export const swatches = ViewPlugin.fromClass(class {
  constructor(view) {this.value=matcher.createDeco(view)}
  update(change) {this.value=matcher.updateDeco(change,this.value)}
},{decorations: plugin=>plugin.value})
