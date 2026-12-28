# テスト用の写真

内蔵の画像生成ツールで作成した架空の人物の写真です。`qa/fixtures/solo.png` に収録し、仮想カメラとWeb版のフィルター確認に使います。`node qa/prepare-face.mjs` で、Web版用の縮小画像 `web/test-face.jpg` とMediaPipe座標 `web/test-face.json` を作成します。フィルターは画像に含まれず、実行時に描画されます。

## 生成時のプロンプト

Use case: photorealistic-natural. Sample camera frame for an offline creative web camera. Generate one realistic landscape 3:2 photograph. Centered, straight-on, friendly young Japanese adult woman age 25, playful and warm natural smile, chin-length dark espresso blunt bob and light wispy fringe, plain charcoal crew neck tee, tiny silver hoop earrings. Both eyes fully visible with catchlights, looking at the lens, no glasses. Center of eyes at 52% down the image. Medium head and shoulder shot with PLENTY of clear headroom above the entire head, about a quarter of frame height clear above her hair for a digital accessory to be added later. Bottom edge crops at upper chest. In a stylish contemporary small creative studio apartment, softly out-of-focus lavender purple lit plaster wall on left behind a small warm glowing amber lamp and shelves, daylight from right window and deep green leafy monstera plant in bokeh to right. Face is lit with soft natural window light, delicate warm skin tones, gentle grain. Candid lifestyle film portrait, polished yet real, like a premium webcam. No objects overlapping face, no graphic art, no animal ears or headwear, no effects on the person, no UI, no text or watermark.

## 2人用の写真

内蔵の画像生成ツールで作成した架空の人物の写真を `qa/fixtures/pair.png` に収録しています。使用したプロンプトは次の通りです。

Create one photorealistic landscape 3:2 photograph, for the offline demo frame of a live face filter camera app. A casual fun snapshot of TWO DIFFERENT adult friends together in a stylish, softly lit Tokyo creative studio room. Looking directly at the camera, both with gentle happy relaxed smiles. Left: a Japanese woman in her mid 20s with dark espresso chin-length bob, light wispy bangs, subtle tiny hoops, charcoal crewneck t-shirt. Right: a Japanese man in his late 20s with a wavy, slightly tousled light chestnut brown haircut showing his eyebrows and wearing a bright soft blue crewneck sweater. Very clear, fully visible eyes and faces, no glasses, no hats, no hands. Both face the camera straight on, no overlap and not leaning together, one on each side. Both equally close to camera and centered horizontally at 29% and 71% of the frame, with eye lines 53% from top. Compose as medium close head and shoulders portrait — leave extra headroom of 23% of frame height of out-of-focus background above both hairstyles to allow drawing digital cat ears later, and include both shoulders. The left background is softly lit lavender with a blurred warm lamp in a room with minimalist shelving. Right background with soft window light, a hint of an out of focus green leafy plant. Realistic skin textures and natural warm skin tones, soft window key light, good detail and subtle film grain, premium webcam portrait. Two people only, no text, watermark, glasses, ear accessories on the hair, no animal ears, no facial decorations or digital filter, no split screen, single continuous background.

## アプリアイコン

笑顔に着けた猫のマスクが、左側から四角いピクセルで組み上がっていく瞬間を表したアイコンです。SVG の原稿を `desktop/icon/` に収録しています。

- `icon.svg`: 64px 以上とツールバー用
- `icon-32.svg`: 32px 専用。目と口を大きくし、額の縞と人の耳を省いています
- `icon-16.svg`: 16px 専用。1画素ずつ配置しています

`node qa/icon.mjs` で macOS 用の `desktop/Lensplay.icns` とツールバー用の `public/icon.png` を出力します。

`desktop/mark.png` は 1.2.0 の最初のアイコンに使った画像で、現在は使用していません。
