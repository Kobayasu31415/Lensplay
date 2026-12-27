// Standalone trajectory tests. No camera, real images or browser needed.
import assert from 'node:assert/strict'
import { Association, LOST_MS, MAX_FACES, describe } from '../src/association.js'

const track = new Association()
const obs = (x,light,y=.5,size=.19) => ({
  x,y,size,colors:light == null ? null : Float32Array.from({length:36},(_,i) => i%3===0 ? light : 0)
})
for (let gap of [0, 5]) {
  track.reset()
  // Same size and no appearance information. Detector order reverses on
  // every frame; one trajectory goes behind another while moving right.
  for (let i=0; i<31; i++) {
    const dx = (i - 15.5)*.02
    const detections = [[obs(.5+dx), 1],[obs(.5-dx), 2]]
    if (Math.abs(i-15.5)<gap) detections.shift()
    if (i%2) detections.reverse()
    assert.deepEqual(track.update(detections.map(d=>d[0]),i*33),detections.map(d=>d[1]))
  }
}

track.reset()
assert.deepEqual(track.update([obs(.12, 51),obs(.87, 87)],0),[1,2])
// A sudden frame cut with the same people in opposite positions, then
// their return to the same side after a detection gap.
assert.deepEqual(track.update([obs(.12, 87),obs(.87, 51)],33),[2,1])
assert.deepEqual(track.update([obs(.88, 54)],66),[1])
assert.deepEqual(track.tracks,[{id:1,visible:true},{id:2,visible:false}])
assert.deepEqual(track.update([],166),[])
assert.deepEqual(track.update([obs(.88, 50),obs(.12, 87)],420),[1,2])
track.update([],420+LOST_MS+1)
assert.deepEqual(track.tracks,[])
assert.deepEqual(track.update([obs(.88,50)],420+LOST_MS+100),[3])

track.reset()
const full = [obs(.1,15),obs(.35,58),obs(.6,115),obs(.85,219)]
assert.deepEqual(track.update(full,0),[1,2,3,4])
assert.deepEqual(track.update(full.slice(1),50),[2,3,4])
assert.deepEqual(track.update([obs(.95,160,.9),...full.slice(1)],100),[5,2,3,4])
assert.equal(track.tracks.length,MAX_FACES)
assert.ok(track.tracks.every(t=>t.visible))
track.reset()
assert.deepEqual(track.tracks,[])

// A known crop must not change normalized positions or scale.
const points=[]
for (const [i,x,y] of [[10,.4,.3],[152,.4,.6],[234,.31,.45],[454,.49,.45],[33,.35,.42],[263,.45,.42]]) {
  points[i]={x,y}
}
const original=describe(points,null,4/3)
for (const [scaleX,scaleY] of [[1.7,1],[1,1.25]]) {
  const cropped=points.map(({x,y})=>({x:(x-.5)*scaleX+.5,y:(y-.5)*scaleY+.5}))
  const result=describe(cropped,null,4/3*scaleY/scaleX,{scaleX,scaleY})
  for (const key of ['x','y','size']) assert.ok(Math.abs(original[key]-result[key])<1e-9)
}
console.log('Association OK • trajectory, occlusion, order, abrupt swap, return, expiry, capacity, crop')
