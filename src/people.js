const $=selector=>document.querySelector(selector)
const colors=['#c2fa73','#abdeff','#ffb1d1','#ffd891']
const tint=id=>colors[(id-1)%colors.length]

// Temporary tracker IDs never enter a saved project. The filter library is
// persistent, but a switch to a new video source starts a fresh set of people.
export class People {
  constructor(items,initial,focus,muted,toast) {
    this.items=items
    this.focus=focus
    this.toast=toast
    this.tracks=[]
    this.faces=[]
    this.target=0
    this.base=initial
    this.assigned=new Map()
    this.nodes=new Map()
    this.labels=true
    this.list=$('#people')
    this.overlay=$('#heads')
    this.all=$('#allPeople')
    this.all.onclick=()=>this.pick(0)
    $('#noFilter').onclick=muted
    $('#labels').onclick=()=>{
      this.labels=!this.labels
      this.overlay.hidden=!this.labels
      $('#labels').setAttribute('aria-pressed',this.labels)
    }
    $('#preview').onclick=e=>{
      if(!this.faces.length || document.body.classList.contains('expanded'))return
      const bounds=e.target.getBoundingClientRect()
      const x=(e.clientX-bounds.x)*e.target.width/bounds.width
      const y=(e.clientY-bounds.y)*e.target.height/bounds.height
      let min=.78, nearest
      for(const f of this.faces){
        const d=Math.hypot((f.center.x-x)/f.width,(f.center.y-y)/f.height)
        if(d<min){ min=d; nearest=f.id }
      }
      if(nearest)this.pick(nearest)
    }
  }
  reset(id, second=null) {
    this.base=id
    this.target=second ? 1 : 0
    this.assigned.clear()
    if(second) this.assigned.set(2,second)
    this.update([],[],true)
  }
  keyFor(id) {return this.assigned.has(id) ? this.assigned.get(id) : this.base}
  get current() {return this.keyFor(this.target)}
  get mixed() {return this.assigned.size>0}
  pick(id) {
    if(this.target===id)return
    this.target=id
    const key=this.current
    this.focus(this.items.find(i=>i.id===key) || this.items.find(i=>i.id===this.base))
    this.paint()
  }
  assign(key) {
    if(this.target===0) {
      this.base=key
      this.assigned.clear()
    } else {
      this.assigned.set(this.target,key)
    }
    this.paint()
  }
  remove(key,replacement) {
    for(const [id,value] of this.assigned)if(value===key)this.assigned.set(id,replacement)
    if(this.base===key)this.base=replacement
  }
  scene(focus,code) {
    const keys=new Set([this.base,...this.assigned.values(),focus])
    const programs=this.items.filter(i=>keys.has(i.id)).map(i=>[i.id,i.id===focus?code:i.applied])
    return {base:this.base,assignments:[...this.assigned],programs,focus}
  }
  update(faces,tracks,reset=false) {
    this.faces=faces
    const ready=tracks.map(t=>t.id+'-'+Number(t.visible)).join()
    const changed=reset || this.signature!==ready
    this.signature=ready
    this.tracks=tracks
    if(changed) {
      if(!reset) {
        for(const id of this.assigned.keys()) {
          if(!tracks.some(t=>t.id===id))this.assigned.delete(id)
        }
      }
      if(!reset && this.target && !tracks.some(t=>t.id===this.target)) {
        this.pick(0)
        this.toast('追跡が終了しました。次の編集対象は全員です')
      }

      this.paint()
    }
    for(const f of faces) {
      const el=this.nodes.get(f.id)?.bubble
      if (!el) continue
      const x=f.center.x/$('#preview').width*100
      const y=(f.forehead.y-f.width*.92)/$('#preview').height*100
      el.style.left='clamp(22px, '+x+'%, calc(100% - 22px))'
      el.style.top='clamp(38px, '+y+'%, calc(100% - 90px))'
    }
  }
  paint() {
    this.all.setAttribute('aria-pressed',this.target===0)
    $('#noFilter').setAttribute('aria-pressed',this.current===null)
    for(const [id,entry] of this.nodes) {
      if(this.tracks.some(t=>t.id===id))continue
      entry.tab.remove()
      entry.bubble.remove()
      this.nodes.delete(id)
    }
    for (const track of this.tracks) {
      const {id,visible}=track
      const name=this.items.find(i=>i.id===this.keyFor(id))?.name || 'なし'
      let entry=this.nodes.get(id)
      if(!entry) {
        const tab=document.createElement('button')
        const num=document.createElement('b'),text=document.createElement('span')
        num.textContent=id
        tab.append(num,text)
        tab.dataset.person=id
        this.list.append(tab)
        const bubble=document.createElement('button')
        bubble.textContent=id
        bubble.className='personBubble'
        bubble.dataset.id=id
        this.overlay.append(bubble)
        for(const btn of [tab,bubble]){
          btn.style.setProperty('--person',tint(id))
          btn.onclick=()=>this.pick(id)
        }
        entry={tab,text,bubble}
        this.nodes.set(id,entry)
      }
      entry.text.textContent=visible ? name : '待機中'
      entry.tab.classList.toggle('waiting',!visible)
      entry.bubble.hidden=!visible
      for(const el of [entry.tab,entry.bubble]) {
        el.setAttribute('aria-pressed',id===this.target)
        el.title='人物 '+id+' ・ '+name+(visible?'':'（再検出を待っています）')
        el.setAttribute('aria-label',el.title)
      }
    }
    this.list.classList.toggle('many',this.tracks.length>3)
    $('#emptyPeople').hidden=!!this.tracks.length
    $('#preview').classList.toggle('pickable',this.faces.length>0)
  }
}
