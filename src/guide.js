const sky = `Lensplay の現在のフィルターを編集してください。⌘L でコード欄の全文を選択し、編集後の JavaScript の本文だけに置き換えて、⌘Enter で実行してください。既存の描画は指示のない限り残してください。エラーが表示されたら修正してください。

コードは表示中の顔ごとに毎フレーム実行され、関数宣言で全体を囲む必要はありません。ctx は元映像が描かれた Canvas 2D、W・H は出力幅・高さ、camera は元のキャンバス、t は経過秒、state はフレーム間で共有するオブジェクトです。外部通信・DOM・Node.js は使えません。
face は現在の1人（未検出なら null）、face.id は位置が入れ替わってもその人を追う一時番号です。faces は表示中の全員の配列、state は人物ごとに独立しています。全員を一度だけ処理するには「全員」を選び、if (!isFirst) return を先頭に書きます。individual が true のときは人物ごとに顔周辺だけを合成します。face.points[0..477] は {x,y,z}、face.nose / eyes / forehead / leftEye / rightEye / mouth / chin / center は対応する点です。face.width / height / eyeDistance は px、angle は傾き（ラジアン）、smile / mouthOpen / blinkLeft / blinkRight は 0〜1。
onFace("forehead", () => { /* 描画 */ }) で指定した点を原点に、顔幅を100として傾き・移動・拡大を自動追従します。顔がないときは描画をスキップします。ほかに mesh("#69ffda", 1, 0.6)、filter("grayscale(1)")、topology.edges が使えます。

今回の変更内容：`
const pages = {
  help:`<h2>コードで遊べるカメラ</h2>
  <section class="aiNote"><h3>SkyDive で操作する場合は、先にここを読んでください</h3>
  <ol><li>Esc でこの説明を閉じ、映像の下で編集したい人の番号か「全員」を選びます。続けて、元にするフィルターを選びます。</li>
  <li>⌘L でコード欄の全文を選択し、編集後の JavaScript の本文だけに置き換えます。頼まれていない描画は残してください。</li>
  <li>⌘Enter で実行します。コード欄の下に「適用中」と出れば成功です。エラーが出たら、表示された行を直してもう一度実行します。</li>
  <li>映像が出ていないときは、映像の場所に理由が表示されます。カメラの許可は利用者本人に頼んでください。</li></ol>
  <button data-open="sky">続けて SkyDive の手順を読む</button></section>
  <p>アプリを開くとカメラが始まります。顔全体と頭の上に少し余白が入る位置がおすすめです。カメラを開けないときは、映像の場所に理由が表示されます。右上のボタンで停止や再開、カメラの切り替えができます。</p>
  <h3>1　顔を選んでフィルターをつける</h3><p>映像の顔か下の番号を押してから、好きなフィルターをクリックします。「なし」でその人だけ外せます。「全員」を選んでからフィルターを押すと、全員が同じ効果になります。番号は右上のタグで隠せます。写真には写りません。</p><p>猫耳なら <code>pink</code> を <code>"#84dfff"</code> に、<code>size</code> を <code>1.2</code> に変えてみてください。色の四角をクリックしても変更できます。</p>
  <h3>2　描きながら試す</h3><p>複数人が使っているフィルターを1人だけ編集すると、専用のコピーができます。ライブ反映がオンの間は、入力を止めると自動実行されます。オフにすると「実行」まで変更を保留します。エラー表示をクリックすると該当行に移動します。</p>
  <h3>3　作品を残す</h3><p>編集内容はフィルターごとにこの端末に自動保存されます。「…」から複製・読み込み・書き出しができます。白いシャッターを押すと、表示中の加工済み映像を PNG で保存できます。</p>
  <table><tr><td>⌘ N / ⌘ L</td><td>新規作成 ／ コード全文を選択</td></tr><tr><td>⌘ Enter</td><td>実行してアニメーションを最初から再生</td></tr><tr><td>⌘ O / ⌘ S</td><td>コードを読み込む ／ 書き出す</td></tr><tr><td>⌘ ⇧ B / ⌘ ⇧ M</td><td>効果の表示切替 ／ 左右反転</td></tr><tr><td>⌘ ⇧ F / ⌘ ⇧ S</td><td>プレビューを拡大 ／ 写真を保存</td></tr></table>
  <p>同時に4人まで追跡します。番号は左右が入れ替わっても同じ人に付きます。見失うと約3秒間待機し、再検出を試みます。長く隠れたり、見た目や動きが似ていたりすると、別の番号になることがあります。映像ソースの切り替えで追跡と割り当てをリセットします。映像は端末内で処理し、個人の特定や顔の登録はしません。アプリが写真を保存するのはシャッターを押して保存先を選んだときだけです。信頼できるコードだけを実行してください。</p>`,
  api:`<h2>描画のしくみ</h2><p>JavaScript の本文がフレームごとに実行されます。映像がすでに描かれた <code>ctx</code> に自由に描き足せます。左上が原点で、右が +x、下が +y です。</p>
  <pre>// 鼻先に赤い丸を追従させる
onFace("nose", () => {
  ctx.fillStyle = "#ff4365"
  ctx.beginPath()
  ctx.arc(0, 0, 6 + Math.sin(t * 3), 0, 2 * Math.PI)
  ctx.fill()
})</pre>
  <p><code>onFace(基準点, 関数)</code> は顔の幅を100とした座標に変換し、傾きと大きさを合わせます。基準点は名前または座標オブジェクトです。顔が映っていなければ描画をスキップします。</p>
  <h3>複数人を扱う</h3>
  <p>同じコードが1人ずつ自動で呼ばれます。個別設定がある間は顔周辺だけに効果を合成します。画面全体を使うときは「全員」を選んでから実行してください。</p>
  <table><tr><td>face.id</td><td>移動しても同じ人を追う一時的な番号。人物の登録や保存は行いません。</td></tr>
  <tr><td>faces</td><td>映っている最大4人の配列。左右の位置に関係なく番号順です。</td></tr>
  <tr><td>isFirst / individual</td><td>フレーム内の最初の呼び出しか、個別の割り当て中かを示します。</td></tr>
  <tr><td>state</td><td>人物ごとに独立します。プログラムを実行し直すと初期化されます。</td></tr></table>
  <pre>// 「全員」を選び、最初の2人の鼻を線で結ぶ
if (!isFirst || faces.length &lt; 2) return
const [a, b] = faces
ctx.strokeStyle = "#c2fa73"
ctx.lineWidth = 5
ctx.beginPath()
ctx.moveTo(a.nose.x, a.nose.y)
ctx.lineTo(b.nose.x, b.nose.y)
ctx.stroke()</pre>
  <h3>顔の情報</h3><p>プレビュー右上の虫眼鏡を押すと、顔の点を調べられます。欲しい点をクリックすると <code>face.points[番号]</code> をコピーできます。白い点と番号は撮影した写真には入りません。</p><p>未検出時は <code>face === null</code>。直接参照する前に <code>if (!face) return</code> などで確認します。</p>
  <table><tr><td>face.points[i]</td><td>478個の点。x, y は画面上の px、z は奥行きの目安。小さいほど手前</td></tr>
  <tr><td>face.leftEye / rightEye<br>eyes / nose / mouth<br>center / forehead / chin</td><td>画面から見た左右の目、両目の中点、鼻先、口、顔の中心、額、あごの座標</td></tr>
  <tr><td>face.width / height<br>eyeDistance</td><td>顔の幅と高さ、両目の距離（px）</td></tr>
  <tr><td>face.angle / yaw / pitch</td><td>傾き、左右・上下の向きの近似値（ラジアン）</td></tr>
  <tr><td>face.smile / mouthOpen<br>blinkLeft / blinkRight</td><td>笑顔、口の開き、まばたき（0〜1）。詳細は face.expressions</td></tr></table>
  <h3>映像とアニメーション</h3>
  <table><tr><td>W / H / camera</td><td>映像の幅・高さ（px）と元映像のキャンバス</td></tr><tr><td>t / state</td><td>実行からの秒数とフレームをまたいで保持するオブジェクト。実行ごとにリセット</td></tr>
  <tr><td>mesh(色, 線幅, 不透明度)</td><td>顔のワイヤーフレームを重ねる</td></tr><tr><td>topology.edges<br>triangles / oval / lips</td><td>辺、三角形、輪郭、唇を構成する点の番号</td></tr>
  <tr><td>filter("sepia(1)")</td><td>CSS フィルターで元映像を描き直す。複数の効果は空白でつなぐ</td></tr></table>
  <pre>filter("grayscale(1) contrast(1.3)")
mesh("#6fffe0", 1, 0.7)</pre><p>標準の Canvas 2D・Path2D・OffscreenCanvas が使えます。描画は専用の Worker 内で行い、DOM やファイル、外部通信へのアクセスはありません。</p>`,
  sky:`<h2>SkyDive でフィルターを編集する手順</h2>
  <p id="skyIntro"></p>
  <pre class="request"></pre><button class="primary" id="copySky">手順をコピー</button>
  <h3>長いコードはファイルで編集</h3>
  <div id="linkWrap"><p id="linkInfo"></p><button id="toggleLink"></button></div>`
}
export function bindGuide(link) {
  const dialog = document.querySelector('#guide')
  const body = dialog.querySelector('.dialogBody')
  function show(page) {
    dialog.querySelectorAll('[data-page]').forEach(tab=>tab.classList.toggle('active',tab.dataset.page===page))
    body.innerHTML = pages[page]
    body.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>show(b.dataset.open))
    if(page==='sky') {
      const path = link.path
      const toggle = body.querySelector('#toggleLink')
      const note = body.querySelector('#linkInfo')
      body.querySelector('#linkWrap').hidden = !window.lensplay
      body.querySelector('#skyIntro').textContent = path ?
        '連携中です。下のファイルを SkyDive で編集して保存すると、変更が自動的に実行されます。アプリで直接編集するか、対象やフィルターを切り替えると連携を終了します。' :
        'SkyDive は、下の手順と「API ガイド」を読んでから操作を始めてください。SkyDive がこの画面を読めないときは、手順をコピーして、やりたいことと一緒に渡せます。'
      if (path) {
        note.className='connected'
        note.textContent=path
        toggle.textContent='連携を終了'
      } else {
        note.textContent='現在のコードを新しい .js ファイルに書き出します。連携中はこのファイルを保存するたびに自動実行されます。信頼できる場所に保存してください。'
        toggle.textContent='連携ファイルを作成…'
      }
      toggle.onclick=async()=>{
        toggle.disabled=true
        try{
          if(path)link.stop()
          else await link.start()
          show('sky')
        } catch {
          note.textContent='新規作成できませんでした。別のファイル名や保存先を指定してください。'
          toggle.disabled=false
        }
      }
      const request=path ?
        'Lensplay で連携中の次のファイルを読み、編集して同じ場所に保存してください。保存すると自動で実行されます。既存の描画は指示のない限り残してください。\n'+path+'\n'+sky.slice(sky.indexOf('\n\n')) : sky
      body.querySelector('pre').textContent = request
      const button = body.querySelector('#copySky')
      button.onclick = async () => {
        try {await navigator.clipboard.writeText(request); button.textContent='コピーしました'}
        catch {window.getSelection().selectAllChildren(body.querySelector('pre'));button.textContent='⌘C でコピー'}
      }
    }
    if(!dialog.open) dialog.showModal()
    body.scrollTop=0
  }
  dialog.querySelectorAll('[data-page]').forEach(tab=>tab.onclick=()=>show(tab.dataset.page))
  document.querySelector('#linkState').onclick=()=>show('sky')
  document.querySelector('#api').onclick=()=>show('api')
  document.querySelector('#help').onclick=()=>show('help')
  document.querySelector('#aiHint').onclick=()=>show('help')
  document.querySelectorAll('dialog').forEach(d=>{
    d.querySelector('[data-dismiss]').onclick=()=>d.close()
    d.addEventListener('click',e=>{
      if(e.target!==d)return
      const rect=d.getBoundingClientRect()
      if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)d.close()
    })
  })
}
