// 同一条海岸从右缘连续进入画面。地标的局部坐标以海平面为 y = 0。
const places = ['lighthouse', 'town', 'harbor', 'bay'];
// 每处地标停留约 60 秒再换下一景，远岸小岛同速轮换。
const sectionSeconds = 60;
const frame = { width: 400, height: 116, originX: 212, waterline: 104 };

export function coastlineLayout(width, horizon, elapsed, reduced = false, seed = 0) {
  const progress = reduced ? 0 : elapsed / sectionSeconds;
  // 矮横屏上灯室与记分牌同高。让出发的岬角靠右、岸段稍短，盖章时仍能看到灯塔。
  const skyRoom = Math.max(0, Math.min(1, (horizon - 120) / 65));
  const spacing = width * (0.34 + 0.14 * skyRoom);
  const openingX = width * (0.92 - 0.16 * skyRoom);
  const scroll = progress * spacing;
  const scale = Math.min(1.2, spacing / (frame.width + 8), horizon / 120);
  const span = frame.width * scale;
  const landmarks = [];
  // 直接找到可能与视口相交的区段，长跑时也只遍历屏幕附近的地标。
  const first = Math.max(0, Math.floor(progress - (width + span) / spacing));
  for (let index = first; index <= Math.floor(progress); index++) {
    const left = index === 0
      ? openingX - frame.originX * scale - scroll
      : width + (index - progress) * spacing;
    if (left >= width || left + span <= 0) continue;
    const kind = places[index % places.length];
    const lap = Math.floor(index / places.length);
    const variant = kind === 'town' || kind === 'harbor' ? (Math.abs(Math.trunc(seed)) + lap) % 6 : 0;
    landmarks.push({ index, kind, left, x: left + frame.originX * scale, variant });
  }
  return { landmarks, scale, scroll };
}

function polygon(c, color, points) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.closePath();
  c.fill();
}

// 岬角和灯塔用同一组局部坐标绘制，随地平线缓慢移动。
function drawLighthouse(c) {
  // 海雾里的远脊、向阳的草坡和下方的岩岸依次叠绘。
  c.fillStyle = '#b5cec5';
  c.beginPath(); c.moveTo(-208, 1); c.bezierCurveTo(-173, -6, -151, -22, -124, -30);
  c.quadraticCurveTo(-108, -34, -91, -30); c.quadraticCurveTo(-64, -28, -43, -15);
  c.lineTo(16, 1); c.fill();
  c.fillStyle = '#9bb7a5';
  c.beginPath(); c.moveTo(-147, 1); c.bezierCurveTo(-109, -7, -92, -21, -68, -22);
  c.bezierCurveTo(-38, -24, -24, -41, 2, -41); c.quadraticCurveTo(31, -42, 54, -29);
  c.quadraticCurveTo(72, -20, 95, -16); c.lineTo(152, 1); c.fill();
  c.fillStyle = '#adc1a7';
  c.beginPath(); c.moveTo(-90, -12); c.quadraticCurveTo(-47, -29, -10, -37);
  c.quadraticCurveTo(18, -43, 43, -31); c.quadraticCurveTo(19, -33, -14, -23);
  c.quadraticCurveTo(-48, -18, -90, -12); c.fill();
  // 小路沿坡折返，在靠近灯塔处逐渐收窄。
  c.fillStyle = '#d7cfad';
  c.beginPath(); c.moveTo(-58, -10); c.bezierCurveTo(-31, -22, 22, -23, 30, -30);
  c.quadraticCurveTo(34, -33, 8, -39); c.quadraticCurveTo(42, -34, 33, -29);
  c.bezierCurveTo(23, -22, -17, -20, -50, -9); c.fill();
  c.fillStyle = '#c9c4a9';
  c.beginPath(); c.moveTo(-119, 1); c.lineTo(-93, -4); c.lineTo(-74, -5); c.lineTo(-60, -12);
  c.lineTo(-41, -11); c.lineTo(-29, -16); c.lineTo(-7, -17); c.lineTo(6, -24);
  c.lineTo(28, -22); c.lineTo(38, -16); c.lineTo(56, -16); c.lineTo(73, -10);
  c.lineTo(112, -7); c.lineTo(130, -3); c.lineTo(164, 1); c.fill();
  c.fillStyle = '#98a99c';
  c.beginPath(); c.moveTo(-63, 1); c.lineTo(-43, -8); c.lineTo(-34, -8); c.lineTo(-38, -2);
  c.lineTo(-18, -6); c.lineTo(-24, 1); c.moveTo(-8, 1); c.lineTo(7, -20); c.lineTo(15, -21);
  c.lineTo(10, -8); c.lineTo(22, -11); c.lineTo(17, 1); c.moveTo(34, 1);
  c.lineTo(41, -12); c.lineTo(53, -13); c.lineTo(47, -4); c.lineTo(64, -5); c.lineTo(61, 1); c.fill();
  c.strokeStyle = '#dad5bb'; c.lineWidth = 1.1;
  c.beginPath(); c.moveTo(-35, -7); c.lineTo(-13, -12); c.moveTo(18, -17); c.lineTo(27, -16);
  c.moveTo(67, -7); c.lineTo(84, -5); c.stroke();
  c.strokeStyle = '#b7b7a1'; c.lineWidth = 0.8;
  c.beginPath(); c.moveTo(-81, -3); c.quadraticCurveTo(-70, -4.5, -61, -7);
  c.moveTo(-30, -10); c.lineTo(-20, -13); c.lineTo(-15, -13);
  c.moveTo(21, -12); c.lineTo(30, -14); c.moveTo(77, -3); c.lineTo(92, -4.6); c.stroke();
  c.strokeStyle = '#e2e5d3';
  c.beginPath(); c.moveTo(-131, -0.5); c.quadraticCurveTo(-115, -2, -103, -1.5);
  c.moveTo(17, -0.6); c.lineTo(32, -1.2); c.moveTo(97, -1); c.lineTo(125, -0.6); c.stroke();
  // 背风侧的树冠沿坡聚集，轮廓之间露出草地。
  c.fillStyle = '#829f90';
  for (const [bx, by, radius] of [[-63,-19,3],[-58,-20,4],[-51,-21,3],[-36,-27,4],[-31,-29,4],[-24,-31,3],[42,-26,3]]) {
    c.beginPath(); c.ellipse(bx, by, radius * 1.4, radius, -0.22, 0, Math.PI * 2); c.fill();
  }
  // 看守屋、塔身阴面和灯室栏杆共用海岸的暖灰与砖红色。
  c.fillStyle = '#e9d8b8'; c.fillRect(15, -44, 16, 7); c.fillStyle = '#bdab92'; c.fillRect(27, -44, 4, 7);
  c.fillStyle = '#b37c63'; c.beginPath(); c.moveTo(13, -43); c.lineTo(18, -49); c.lineTo(28, -49); c.lineTo(33, -43); c.fill();
  c.fillStyle = '#7b8e86'; c.fillRect(19, -41.8, 2, 2.6); c.fillRect(24, -41.8, 2, 4.8);
  c.fillStyle = '#fbebcb';
  c.beginPath(); c.moveTo(-3, -39); c.lineTo(0, -72); c.lineTo(8, -72); c.lineTo(12, -39); c.fill();
  c.fillStyle = '#cf8e74'; c.beginPath(); c.moveTo(-1.5, -55); c.lineTo(-1, -61); c.lineTo(9.3, -61); c.lineTo(10.1, -55); c.fill();
  c.fillStyle = 'rgba(100,112,101,.23)'; c.beginPath(); c.moveTo(5.5, -72); c.lineTo(8, -72);
  c.lineTo(12, -39); c.lineTo(6.5, -39); c.fill();
  c.fillStyle = '#738b83'; c.fillRect(1.8, -66, 1.6, 2.6); c.fillRect(2.2, -48, 1.6, 2.7);
  c.fillRect(2, -43, 3, 4); c.fillRect(-2.5, -72, 13, 1.8);
  c.strokeStyle = '#788f88'; c.lineWidth = 0.8;
  c.strokeRect(-2.3, -75, 12.5, 3.1);
  c.beginPath(); c.moveTo(0.8, -75); c.lineTo(0.8, -72); c.moveTo(7.4, -75); c.lineTo(7.4, -72); c.stroke();
  c.fillStyle = '#637f7c'; c.fillRect(-0.1, -80, 8.5, 7.5);
  c.fillStyle = '#ffe4a7'; c.fillRect(1.1, -79, 2.5, 4.8); c.fillStyle = '#d6d9b6'; c.fillRect(4.6, -79, 2.2, 4.8);
  c.fillStyle = '#b77560'; c.beginPath(); c.moveTo(-2, -80); c.quadraticCurveTo(0, -83, 4.1, -85);
  c.quadraticCurveTo(8.2, -83, 10.3, -80); c.fill();
  c.strokeStyle = '#76877d'; c.beginPath(); c.moveTo(4.1, -85); c.lineTo(4.1, -87); c.stroke();
}

const plaster = [
  ['#f2dfba', '#ccbda4'], ['#e9c6a7', '#c4a58e'],
  ['#f5e9ce', '#d0c7ae'], ['#e6d9af', '#beb999'],
];
const tiles = ['#be7763', '#cd8a6a', '#aa7062', '#ce967d'];

function hillsideHouse(c, x, y, width, height, style) {
  c.save();
  c.translate(x, y);
  const [sun, shade] = plaster[style % plaster.length];
  const ridge = -height - 4 - style % 4;
  c.fillStyle = shade;
  c.fillRect(0, -height, width, height);
  polygon(c, sun, [[0, 0], [0, -height], [width * 0.22, ridge],
    [width * 0.47, -height], [width * 0.47, 0]]);
  if (style % 3 === 0) {
    c.fillStyle = '#cdb59c'; c.fillRect(width * 0.7, ridge - 4, 2.6, 7);
    polygon(c, tiles[style % tiles.length], [[-2, -height], [width * 0.26, ridge - 1],
      [width * 0.69, ridge - 1], [width + 2, -height], [width * 0.44, -height + 1]]);
  } else {
    polygon(c, tiles[style % tiles.length], [[-1, -height], [width * 0.22, ridge - 1],
      [width * 0.77, ridge - 1], [width + 2, -height], [width * 0.45, -height + 0.5], [width * 0.22, ridge + 1]]);
  }
  c.fillStyle = '#8c9890';
  c.fillRect(width * 0.18, -height + 3, 2.6, 4);
  c.fillRect(width * 0.61, -height + 2.5, 2.2, 3.5);
  if (height > 15) c.fillRect(width * 0.22, -5, 3, 5);
  if (style % 3 === 1 && height > 13) {
    polygon(c, '#8fa99e', [[width * 0.46, -8], [width - 2, -8], [width, -5], [width * 0.42, -5]]);
    c.fillStyle = '#ac9e86'; c.fillRect(width * 0.5, -3, width * 0.4, 1.4);
  }
  c.restore();
}

function drawTown(c, variant) {
  c.fillStyle = '#a4bcb0';
  c.beginPath(); c.moveTo(-208, 1); c.bezierCurveTo(-153, -11, -137, -35, -103, -41);
  c.bezierCurveTo(-68, -43, -47, -66, -17, -54); c.bezierCurveTo(38, -42, 83, -12, 168, 1); c.fill();
  c.fillStyle = '#bbc5a6';
  c.beginPath(); c.moveTo(-191, 1); c.bezierCurveTo(-128, -12, -99, -38, -49, -46);
  c.bezierCurveTo(0, -59, 41, -24, 90, -14); c.lineTo(165, 1); c.fill();

  // 柏树勾出城后山脊。两排房屋有意错开，让屋顶间能看到坡地和巷口。
  for (const [x, y, h] of [[-119, -28, 18], [-113, -29, 12], [-78, -42, 16],
    [-13, -45, 18], [-7, -43, 14], [41, -25, 18], [48, -22, 12], [94, -11, 14]]) {
    c.fillStyle = '#829e91';
    c.beginPath(); c.moveTo(x - 2, y); c.quadraticCurveTo(x - 5, y - h * 0.36, x + 1, y - h);
    c.quadraticCurveTo(x + 5, y - h * 0.3, x + 2, y); c.fill();
  }
  const upper = [[-177, -5, 17], [-149, -14, 27], [-125, -22, 17], [-99, -31, 32],
    [-68, -39, 15], [-27, -41, 27], [1, -34, 17], [27, -24, 30], [62, -16, 18], [91, -8, 22]];
  for (const [i, [x, y, w]] of upper.entries()) {
    const style = variant + i * 5;
    hillsideHouse(c, x, y, w - style % 4, 9 + (style % 3) * 4, style);
  }
  // 方形钟楼和双拱窗在窄屏上也能与岬角的条纹灯塔区分。
  c.fillStyle = '#f3ddba'; c.fillRect(-47, -75, 13, 40);
  c.fillStyle = '#c9b59e'; c.fillRect(-34, -75, 6, 40);
  c.fillStyle = '#e3c9a8'; c.fillRect(-49, -76, 22, 3);
  polygon(c, '#b47163', [[-50, -76], [-39, -89], [-26, -76]]);
  polygon(c, '#ce9074', [[-50, -76], [-39, -89], [-36, -76]]);
  c.fillStyle = '#798e89';
  for (const x of [-44, -38]) {
    c.beginPath(); c.arc(x + 1.6, -69, 1.6, Math.PI, 0);
    c.lineTo(x + 3.2, -62); c.lineTo(x, -62); c.fill();
  }
  c.fillStyle = '#d1bba0'; c.fillRect(-47, -59, 19, 1.5);
  c.fillStyle = '#fff1cf'; c.beginPath(); c.arc(-40.5, -53, 3.3, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#97a093'; c.lineWidth = 0.9;
  c.beginPath(); c.moveTo(-40.5, -55.3); c.lineTo(-40.5, -53); c.lineTo(-38.7, -52); c.stroke();

  c.fillStyle = '#b1bda0';
  c.beginPath(); c.moveTo(-180, 0); c.quadraticCurveTo(-103, -9, -58, -28);
  c.bezierCurveTo(-18, -42, 34, -22, 78, -18); c.lineTo(167, 1); c.fill();
  c.strokeStyle = '#e4d6b5'; c.lineWidth = 2.6;
  c.beginPath(); c.moveTo(-107, -9); c.bezierCurveTo(-70, -15, -23, -29, 15, -25);
  c.quadraticCurveTo(42, -23, 13, -18); c.quadraticCurveTo(-10, -12, -23, -3); c.stroke();
  const lower = [[-144, -4, 28], [-110, -9, 24], [-80, -14, 29], [-41, -19, 24],
    [-12, -12, 22], [18, -9, 31], [53, -6, 25], [83, -3, 30], [118, -1, 21]];
  for (const [i, [x, y, w]] of lower.entries()) {
    const style = variant * 3 + i;
    hillsideHouse(c, x + style % 5, y, w, 11 + (style % 4) * 3, style);
  }
  polygon(c, '#bac0aa', [[-206, 1], [-152, -3], [-86, -4], [-30, -8], [9, -7],
    [37, -4], [105, -3], [151, -2], [179, 0], [156, 2], [-111, 2]]);
  polygon(c, '#d9ccae', [[-94, -1], [-37, -7], [8, -7], [41, -3], [16, 1], [-72, 1]]);
  c.fillStyle = '#9fac9d';
  for (const x of [-27, -17, -7, 3]) {
    c.beginPath(); c.arc(x, -1.3, 2.2, Math.PI, 0); c.lineTo(x + 2.2, 1); c.lineTo(x - 2.2, 1); c.fill();
  }
  c.fillStyle = '#e9dbbb'; c.fillRect(-37, -7, 46, 1.4); c.fillRect(41, -2, 28, 1);
  c.fillStyle = 'rgba(140,155,140,.32)'; c.fillRect(-128, 2, 91, 1.6); c.fillRect(12, 3.5, 68, 1);
}

function fishingBoat(c, x, y, scale, style) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  const mast = -38 - (style % 3) * 5;
  c.strokeStyle = '#8c9994'; c.lineWidth = 0.95;
  c.beginPath(); c.moveTo(-20, -3); c.lineTo(1, mast + 2); c.lineTo(23, -3);
  c.moveTo(-8, -17); c.lineTo(15, -27); c.lineTo(8, -6); c.stroke();
  c.fillStyle = '#85958d'; c.fillRect(0, mast, 1.6, -mast - 2);
  polygon(c, '#c58770', [[1, mast], [10, mast + 2], [1, mast + 4]]);
  c.fillStyle = 'rgba(130,159,147,.5)';
  c.beginPath(); c.moveTo(2, -17); c.lineTo(15, -27); c.quadraticCurveTo(13, -12, 7, -10); c.fill();
  c.fillStyle = '#e5d8b8'; c.fillRect(-13, -11, 13, 8);
  c.fillStyle = '#819a9a'; c.fillRect(-11, -10, 4, 3); c.fillRect(-5, -10, 3, 3);
  c.fillStyle = '#a89e86'; c.fillRect(-15, -12, 17, 2);
  polygon(c, style % 2 ? '#9e7566' : '#668d90',
    [[-24, -4], [-10, -3], [12, -3], [26, -7], [20, 0], [12, 2], [-15, 2]]);
  c.strokeStyle = '#f2dfbd'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(-21, -3); c.quadraticCurveTo(7, 0, 24, -5); c.stroke();
  c.fillStyle = 'rgba(91,140,144,.26)'; c.fillRect(-15, 3, 32, 1.4);
  c.restore();
}

function drawHarbor(c, variant) {
  c.fillStyle = '#b4c7b3';
  c.beginPath(); c.moveTo(-203, 0); c.bezierCurveTo(-146, -3, -130, -16, -97, -15);
  c.bezierCurveTo(-64, -19, -51, -9, -18, -11); c.quadraticCurveTo(69, -20, 139, 0); c.fill();
  // 远侧的鱼仓和木吊杆，近侧是护港石堤，两段堤岸之间留出水道。
  c.fillStyle = '#d6c8a9'; c.fillRect(-36, -17, 40, 13); c.fillRect(6, -22, 43, 18);
  polygon(c, '#8da6a0', [[-40, -16], [-31, -23], [-4, -23], [6, -16]]);
  polygon(c, '#a0b4a7', [[-40, -16], [-31, -23], [-23, -23], [-29, -16]]);
  polygon(c, '#9f9990', [[3, -21], [12, -28], [41, -28], [53, -21]]);
  c.fillStyle = '#91a299'; c.fillRect(-28, -13, 10, 8); c.fillRect(-12, -13, 10, 8);
  c.fillRect(13, -17, 11, 11); c.fillRect(31, -17, 11, 11);
  c.strokeStyle = '#89998d'; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(62, -4); c.lineTo(66, -47); c.lineTo(94, -56);
  c.moveTo(69, -4); c.lineTo(66, -34); c.lineTo(94, -56); c.stroke();
  c.lineWidth = 0.9; c.beginPath(); c.moveTo(92, -54); c.lineTo(92, -29); c.quadraticCurveTo(89, -25, 88, -29); c.stroke();
  polygon(c, '#a6afa1', [[-84, -5], [67, -8], [135, -5], [150, -2], [-81, -1]]);
  c.fillStyle = '#849b92';
  for (const x of [-71, -54, 55, 80, 112, 129]) c.fillRect(x, -5, 2, 7);

  const berths = variant % 2 ? [-133, -60, 96] : [-124, 13];
  c.fillStyle = '#b9a489'; c.fillRect(-70, -10, 8, 5); c.fillRect(-60, -12, 6, 7);
  for (const [i, x] of berths.entries()) {
    const style = i + variant;
    fishingBoat(c, x + style % 5 * 2, 3 + i % 2 * 2, 0.92 + (style % 3) * 0.14, style);
  }
  polygon(c, '#a2aaa0', [[-208, 1], [-182, -4], [-168, -3], [-153, 0], [-143, 3], [-138, 5], [-176, 5]]);
  polygon(c, '#dbd1b6', [[-208, 1], [-182, -6], [-168, -5], [-148, 0], [-138, 3], [-154, 1], [-174, -2]]);
  polygon(c, '#a5aea2', [[88, 4], [122, -1], [156, -2], [179, 1], [150, 2], [108, 5]]);
  c.fillStyle = 'rgba(101,144,143,.32)'; c.fillRect(-173, 6, 73, 1.5); c.fillRect(88, 6, 48, 1);
}

function drawBay(c) {
  // 左岸的天然石拱透出海天，右侧仅留低矮背风岛，中间开出一片水面。
  c.fillStyle = '#b4c9bd';
  c.beginPath(); c.moveTo(-208, 1); c.bezierCurveTo(-186, -7, -177, -25, -164, -29);
  c.quadraticCurveTo(-148, -34, -133, -18); c.quadraticCurveTo(-124, -6, -104, 1); c.fill();
  c.fillStyle = '#c4bba0';
  c.beginPath(); c.moveTo(-186, 1); c.lineTo(-171, -13); c.lineTo(-153, -20);
  c.lineTo(-143, -36); c.lineTo(-119, -42); c.lineTo(-93, -37); c.lineTo(-71, -34);
  c.lineTo(-54, -26); c.lineTo(-44, -2); c.lineTo(-53, 1); c.lineTo(-63, -12);
  c.bezierCurveTo(-72, -28, -89, -27, -96, -10); c.lineTo(-102, 1); c.closePath(); c.fill();
  polygon(c, '#a3ac98', [[-185, 1], [-151, -17], [-140, -31], [-129, -30], [-136, -14],
    [-127, -18], [-140, 1]]);
  polygon(c, '#e0d2b1', [[-154, -20], [-143, -37], [-119, -43], [-92, -38], [-70, -35],
    [-54, -26], [-77, -30], [-119, -34], [-139, -29]]);
  polygon(c, '#a9b79b', [[-145, -36], [-124, -45], [-106, -44], [-90, -39], [-71, -35], [-110, -39], [-131, -36]]);
  c.fillStyle = '#a59f89';
  c.beginPath(); c.moveTo(-106, 1); c.quadraticCurveTo(-100, -22, -83, -24);
  c.quadraticCurveTo(-71, -27, -63, -12); c.bezierCurveTo(-77, -31, -92, -19, -97, -6);
  c.lineTo(-101, 1); c.fill();
  c.strokeStyle = '#ded3b7'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(-146, -22); c.lineTo(-119, -28); c.lineTo(-109, -28);
  c.moveTo(-134, -17); c.lineTo(-116, -22); c.moveTo(-63, -23); c.lineTo(-57, -19); c.stroke();
  polygon(c, '#a4b5a9', [[-14, 1], [-9, -5], [-6, -13], [0, -15], [5, -9], [8, -2], [20, 1]]);
  c.fillStyle = '#a5beb1';
  c.beginPath(); c.moveTo(52, 1); c.bezierCurveTo(78, -2, 94, -17, 112, -17);
  c.bezierCurveTo(133, -18, 145, -5, 179, 1); c.fill();
  polygon(c, '#c7c7aa', [[79, 1], [106, -8], [125, -10], [148, -3], [168, 1]]);
  c.fillStyle = 'rgba(120,157,146,.32)'; c.fillRect(-159, 2, 52, 1.7); c.fillRect(-60, 2, 14, 1);
  c.fillRect(86, 1.8, 66, 1); c.fillStyle = '#d1e5d7'; c.fillRect(-128, 5, 29, 1); c.fillRect(-8, 3, 14, 1);
}

const drawings = { lighthouse: drawLighthouse, town: drawTown, harbor: drawHarbor, bay: drawBay };
const sprites = new Map();

function landmarkSprite(kind, variant, resolution) {
  const previous = sprites.get(kind);
  if (previous?.variant === variant && previous.resolution === resolution) return previous.canvas;
  // 每种地标只保留一张透明小画布，屋顶和船具仅在换圈或像素倍率改变时重新描画。
  const canvas = document.createElement('canvas');
  canvas.width = frame.width * resolution;
  canvas.height = frame.height * resolution;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.setTransform(resolution, 0, 0, resolution, frame.originX * resolution, frame.waterline * resolution);
  drawings[kind](c, variant);
  sprites.set(kind, { variant, resolution, canvas });
  return canvas;
}

export function drawCoastalLandmarks(c, horizon, { landmarks, scale }, pixelScale) {
  for (const { kind, left, x, variant } of landmarks) {
    const sprite = pixelScale && landmarkSprite(kind, variant, Math.ceil(pixelScale * scale * 4) / 4);
    if (sprite) {
      c.drawImage(sprite, left, horizon - frame.waterline * scale, frame.width * scale, frame.height * scale);
    } else {
      c.save(); c.translate(x, horizon); c.scale(scale, scale);
      drawings[kind](c, variant);
      c.restore();
    }
  }
}
