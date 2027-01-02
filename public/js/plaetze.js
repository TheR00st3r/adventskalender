// Feste Plätze im Dorf und im Umland. Früher wurden sie beim Laden gesucht (bester freier Fleck); dabei verschob jede kleine Änderung (neue Rennstrecke,
// längerer Bahnsteig) der Reihe nach Loipe, Krippe, Wegweiser und Glockenspiel. Wer hier etwas dazustellt, wählt selbst einen freien Platz; die Tests
// (village, glockenspiel, smjump …) melden Überschneidungen. Koordinaten in Metern (x nach Osten, z nach Süden), Dorfmitte 0 / 0.
// Begehbare Welt: Kreis um die Dorfmitte plus weitere Gebiete als Vielecke [x, z]. Wer außerhalb etwas Neues baut, erweitert diese Liste.
// (Die Rennstrecke hat zusätzlich ihren eigenen Korridor, world.js raceKeep.)
export const WELT = {
  radius: 96,
  gebiete: [
    // Skikessel und Ausläufer: Rand auf den Innenflanken der Kämme, man kommt nicht dahinter
    [[-2, -72], [-30, -76], [-142, -80], [-142, -252], [-44.5, -252], [-44.5, -316], [-22, -342], [3, -362], [56, -362], [80, -342], [142, -314], [142, -130], [112, -106], [101, -96], [101, -68], [94, -32], [90, -8], [60, -40], [30, -72]],
    // Skisprung (skisprung.js) östlich außerhalb von Ostkamm und Umfahrung (Bahn x ≈ 195…213, Berg x ≈ 125…285): Zugang vom Dorfrand im Osten und auf dem Laternenweg (beidseits rund 6,5 m Platz neben dem Belag);
    // hinter dem Turm eine Ausbuchtung für die Station der Transfer-Gondel
    [[88, 24], [102, -18], [146, -61.5], [121, -59], [108.6, -57], [103.5, -55], [99.6, -52.4], [94.5, -47.5], [84, -50], [88, -65], [103.4, -73.5], [119, -76.3], [143, -79.3], [159, -81.7], [170, -85.5], [172, -90], [172, -101], [176, -105], [176, -236], [195.5, -241.5], [195.5, -269.3], [203.1, -270.3], [206.1, -276.2], [212.7, -272.8], [216, -271], [216, -254.5], [217, -251.2], [223.3, -251.2], [223.3, -244.8], [217, -244.8], [217, -241.5], [232, -236], [232, -66], [212, -48], [202, -46.5], [160, -36], [128, 10], [106, 40]],
  ],
};

export const PLAETZE = {
  // Gletscherpfad (gletscher.js) an der Westflanke des Skigebiets: vom Ring im Dorf in Kehren hinauf (Höhenlinien-Rechnung), ein Bergbach quert den Weg auf einer Terrasse
  // (Furt mit Trittsteinen bei cross), oben die Höhle (Portal x / z, Achse dx / dz ins Innere, y = Boden am Portal, Länge, seitlicher Bogen, Anstieg).
  // abgrund: Kapseln [ax, az, bx, bz, r, D], die das Gelände außen neben den Kehren um D Meter absenken (Lippe bei Abstand r zur Achse); lip = Seite der Pfosten
  gletscher: {
    way: [[-32, -37], [-36, -54], [-41, -72], [-44, -92], [-60, -103], [-76, -105.7], [-92, -108.3], [-108, -111], [-113.4, -116.9], [-108, -121], [-92.7, -123.7], [-77.3, -126.3], [-62, -129], [-56.6, -134.9], [-62, -139], [-77.3, -141.7], [-92.7, -144.3], [-108, -147], [-113.4, -152.9], [-108, -157], [-92.7, -159.7], [-77.3, -162.3], [-62, -165], [-56.6, -170.9], [-62, -175], [-77.3, -177.7], [-92.7, -180.3], [-108, -183], [-113.4, -188.9], [-108, -193], [-92.7, -195.7], [-83, -197.4]],
    after: [[-77, -198.4], [-62, -201], [-56.6, -206.9], [-62, -211], [-71, -212.8], [-79, -214.3], [-84.4, -219.4], [-79, -224], [-66, -226.6], [-52, -228.3], [-35.5, -226.8]],   // letzte Kehre kurz: oben bleibt nur ein kurzes ebenes Stück zur Höhle
    top: [[-40,-226.9], [-31,-226], [-25,-229.5], [-19,-233.5], [-13,-238.5], [-8,-244.5], [-4,-251], [-4,-258], [-8,-264], [-13,-273], [-10,-285], [-4,-295], [2,-306], [3,-318], [1,-328], [6,-337], [21,-342], [38,-341], [51,-335], [56,-326]],   // weiter hinauf zur Bergstation (lange, sanfte Bögen an der Ostflanke des Kamms)
    topY: [57.8, 58, 58.2, 58.4, 58.6, 58.9, 59.1, 59.4, 59.6, 59.9, 60.2, 60.5, 60.8, 61.1, 61.5, 61.8, 62.1, 62.5, 62.8, 63.1, 63.5, 63.9, 64.2, 64.6, 64.9, 65.3, 65.7, 66, 66.4, 66.7, 67.1, 67.5, 67.8, 68.2, 68.5, 68.8, 69.2, 69.5, 69.8, 70.2, 70.5, 70.8, 71.1, 71.4, 71.6, 71.9, 72.2, 72.4, 72.6, 72.9, 73.1, 73.3, 73.4, 73.4, 73.4, 73.4, 73.4, 73.4, 73.4, 73.4, 73.4, 73.4, 73.4, 73.4, 73.4, 74, 74, 74, 74],   // Bretthöhe des oberen Wegs alle 3 m (Steigung höchstens 0,45, Einschnitt in den Hang bis 7 m)
    bridge: { halfLength: 16, x: -43.3, z: -84.1, dx: -0.1396, dz: -0.9902, h: 5.2 },   // Fußgängerbrücke über das Gleis (PolarXpress) an der Kreuzung mit dem Weg
    creek: [[-81.6, -207.2], [-81.1, -204.3], [-80.6, -201.1], [-80, -197.9], [-79.4, -194.4], [-78.9, -191.5]],
    cross: { x: -80, z: -197.9 },
     pond: { x: -78.4, z: -188.5, y: 40.5, r: 4 },
    // Trasse mit gleichmäßigem Gefälle: Höhe am Start, an der Furt (natürliches Gelände dort) und am Portal (cave.y); dazwischen linear nach Weglänge
    y0: 0, yCross: 47.4,
    cave: { x: -34, z: -229.5, y: 58.5, dx: 0, dz: -1, len: 32, bend: 2.4, rise: 4 },
    // Westhang (Gletschermassiv): wächst westlich des Westkamms aus dem Tiefland bis zur Kronenhöhe an; x0/x1 West/Ost, zN/zS Nord/Süd, y0/y1 Höhe am Nord- bzw. Südende der Rampe
    massiv: { x0: -138, x1: -48, zN: -100, zS: -228, y0: 3, y1: 58 },
    abgrund: [],
  },
  // Transfer-Gondel (gondel.js) vom Gipfel zum Turmfuß der Skisprungschanze: y = Boden der Station, stuetzen mit Bodenhöhe y und Seilhöhe h; blick = dorthin schaut man
  // nach dem Aussteigen am Turm (Schild und Startknopf des Skispringens)
  gondel: {
    gipfel: { x: 92, z: -330, y: 73.38 }, turm: { x: 207, z: -272, y: 55.7 },
    stuetzen: [{ x: 113.4, z: -319.21, y: 71.73, h: 13 }, { x: 177.58, z: -286.84, y: 57.16, h: 12 }],
    blick: { x: 211.5, z: -262 },
  },
  // Zaun oben an der Schanze um Turm, Gondelstation und Bergstation des Schrägaufzugs, 0,45 m außerhalb der Weltgrenze (WELT); quer zum Hang mit je einem Durchgang westlich und östlich der Bahn,
  // an der Bergstation schließt er an deren Geländer an. Linienzüge [x, z]
  schanzenzaun: [
    [[196.3, -241.5], [195.05, -241.5], [195.05, -269.7], [202.4, -270.75]], [[212.9, -273.2], [216.45, -271.3], [216.45, -254.6], [216.9, -251.2]],
    [[216.9, -245.1], [216.9, -241.5], [211.8, -241.5]], [[199.1, -241.5], [201, -241.5]], [[205, -241.5], [209, -241.5]],
  ],
  // Laternenweg zum Skisprung (schanzenweg.js): vom äußeren Ringweg geradeaus über das Gleis (weit vor dem Tunnel) und in einem weiten Bogen über den flachen Rücken im Osten zur
  // Arena der Schanze (schanzenanlage.js). laterne = Abstand der Laternen. boden = Trasse, die wegBoden() ins Gelände legt: höchstens steil längs, quer eben bis eben Meter neben der Mitte,
  // Böschung bis rand. platz = Abstellplatz fürs Schneemobil (Mitte, Breite b, Tiefe t), steg = Abzweig vor der Arena herum zur Talstation des Schrägaufzugs, frei = Rechtecke [x0, x1, z0, z1] der Arena, dort bleibt der Boden
  schanzenweg: {
    pts: [[27.3, -9.4], [34, -11.2], [40, -10.4], [46, -11.6], [50, -14.3], [52.9, -17.5], [56.7, -22.2], [60.5, -26.9], [64.3, -31.6], [68.8, -35.2], [74.3, -38.4], [79.5, -42.6], [84, -47.8], [88.5, -53.3], [93.5, -58.3], [99.5, -62.4], [106, -65], [113, -66.6], [120, -67.6], [128, -68.6], [136, -69.6], [144, -70.6], [152, -71.7], [160, -73], [167, -74.7], [173, -76.9], [177.6, -79.6], [180.6, -83.2], [181.9, -87.5], [182.1, -91.6], [183.2, -94.6], [185.8, -96], [189.6, -96]],
    breite: 3.4, laterne: 12, boden: { steil: 0.27, eben: 6.4, rand: 13 },
    // mobile = was dort parkt (alle fahrbar, z = Platz, lack = Umfärbung des roten Lacks); bei z -91.5 bleibt ein Platz frei
    platz: { x: 176.9, z: -91.5, b: 6.6, t: 14, mobile: [{ z: -96.5, name: 'Gelbes Schneemobil', lack: [1.5, 0.95, 0.05] }, { z: -94, name: 'Grünes Schneemobil', lack: [0.05, 0.62, 0.2] }, { z: -89, name: 'Violettes Schneemobil', lack: [0.5, 0.1, 0.95] }, { z: -86.5, name: 'Snowbike', bike: true }] },
    steg: [[181, -81.6], [184.6, -76.6], [190, -72.4], [197, -70.2], [204, -69.8], [211, -70.8], [217.6, -74], [222.4, -79.6], [225.2, -87], [226.2, -95], [226, -101.5], [224.8, -107.4], [221, -111.2], [218.8, -111.3], [217.9, -113.2]],
    frei: [[182.2, 187.8, -126, -99.5], [189.5, 217, -142, -74.5]],
  },
  // Feine Bodenstücke [x0, x1, z0, z1] (Vielfache von 3) um Bach mit Teich und um die Höhle des Gletscherpfads
  gletscherBoden: [[-99, -60, -216, -177], [-54, -15, -261, -216]],
  // Lebende Krippe (crib.js): Stall bei x / z (Abstand r und Winkel a zur Mitte), fx / fz = Platz davor, rot = Drehung
  krippe: { x: 15.2364, z: -15.1691, r: 21.5, a: 5.5, fx: 12.1183, fz: -12.0647, rot: -0.7876 },
  // Dorfwegweiser, in der Reihenfolge der Schildergruppen (village.js teilt die Ziele nach ihrer Richtung auf)
  wegweiser: [{ x: 10.1, z: -16.56 }, { x: -1.61, z: 10.68 }, { x: -15.03, z: -11.63 }],
  // Glockenspiel auf dem Weihnachtsmarkt; fx / fz = Blickrichtung der Front
  glockenspiel: { x: -12.9992, z: 5.3068, fx: -0.8843, fz: 0.4669 },
  // Zweites (blaues) Schneemobil am östlichen Dorfrand
  blauesSchneemobil: { x: 39, z: 5 },
  // Buckel zum Springen mit dem Schneemobil: Mitte, Radius R, Höhe H, lanes = Richtungen (rad) mit freiem Anlauf und Landung
  schneewellen: [
    { x: -60, z: -2, R: 6, H: 1.4, lanes: [0, 0.785, 1.571, 2.356, 3.142, 3.927, 4.712, 5.498] },
    { x: -48, z: -56, R: 6, H: 1.3, lanes: [0, 0.785, 1.571, 2.356, 3.142, 3.927, 4.712, 5.498] },
    { x: 64, z: -42, R: 6, H: 1.5, lanes: [0, 1.571, 3.142, 4.712] },
    { x: -24, z: -64, R: 6, H: 1.4, lanes: [0, 2.356, 3.142, 5.498] },   // beide westlichen Buckel abseits von Gletscherweg und Brückenrampe
  ],
  // Feine Bodenstücke unter den Buckeln [x0, x1, z0, z1], auf Gitterlinien (Vielfache von 3); wer einen Buckel verschiebt, zieht sie mit (der erste liegt schon im feinen Boden der Rennstrecke)
  schneewellenBoden: [[57, 72, -48, -36], [-57, -39, -66, -54], [-45, -39, -54, -45], [-33, -15, -75, -54]],
  // Sternschanze: Absprung bei x / z, Anlaufrichtung dx / dz; der Stern hängt dahinter über seiner Tanne
  sternschanze: { x: 49, z: 25, dx: 0.7071067811865476, dz: 0.7071067811865475 },
  // Schiebeschlitten: start = wo sie beim Aufbau stehen (danach richten sich Kota und Sauna), kota / sauna = wohin sie anschließend rücken; dx / dz = Blickrichtung
  schiebeschlitten: {
    start: [{ x: -46, z: -36, dx: -0.9805, dz: 0.1964 }, { x: 62, z: 12, dx: -0.9963, dz: 0.0858 }],
    kota: { x: -58.3449, z: -32.4363, dx: 0.8204, dz: -0.5663 },
    sauna: { x: 24, z: 27, dx: 0.6644, dz: 0.7474 },
  },
  // Bäume, die der Loipe weichen
  loipeBaum: [[-18.004, 23.84], [-19.781, 25.045]],
  // Rundloipe als geschlossener Linienzug (rund 1 m Punktabstand)
  loipe: [
    [-17.247, -40.241], [-16.183, -38.882], [-15.137, -37.569], [-14.127, -36.329], [-13.173, -35.169], [-12.29, -34.078], [-11.493, -33.033], [-10.783, -32.016],
    [-10.144, -31.013], [-9.547, -30.016], [-8.729, -29.247], [-7.911, -28.478], [-6.942, -27.962], [-5.968, -27.457], [-4.985, -26.971], [-3.997, -26.504],
    [-3.006, -26.054], [-2.02, -25.615], [-1.046, -25.179], [-0.089, -24.729], [0.846, -24.25], [1.761, -23.736], [2.663, -23.198], [2.917, -22.238],
    [3.138, -21.269], [3.331, -20.294], [3.509, -19.316], [4.073, -18.492], [4.637, -17.668], [5.396, -17.015], [6.155, -16.364], [6.916, -15.714],
    [7.678, -15.065], [8.441, -14.417], [9.158, -13.719], [9.873, -13.019], [10.585, -12.315], [11.293, -11.608], [11.997, -10.897], [12.698, -10.182],
    [13.397, -9.466], [14.064, -8.72], [14.734, -7.976], [15.407, -7.236], [16.085, -6.5], [16.766, -5.767], [17.727, -5.497], [18.727, -5.492],
    [19.726, -5.49], [20.726, -5.492], [21.698, -5.702], [22.664, -5.936], [23.617, -6.212], [24.554, -6.538], [25.473, -6.914], [26.378, -7.328],
    [27.275, -7.761], [28.171, -8.19], [29.077, -8.589], [29.997, -8.943], [30.933, -9.25], [31.877, -9.526], [32.864, -9.394], [33.848, -9.244],
    [34.827, -9.056], [35.798, -8.834], [36.763, -8.586], [37.717, -8.305], [38.654, -7.984], [39.566, -7.613], [40.441, -7.181], [41.27, -6.68],
    [42.048, -6.11], [42.758, -5.466], [43.323, -4.71], [43.712, -3.831], [44.017, -2.895], [44.268, -1.936], [44.416, -0.961], [44.417, 0.026],
    [44.323, 1.015], [44.19, 2.004], [44.04, 2.993], [43.885, 3.981], [43.717, 4.968], [43.54, 5.952], [43.353, 6.935], [43.154, 7.916],
    [42.941, 8.893], [42.71, 9.866], [42.46, 10.834], [42.185, 11.794], [41.883, 12.746], [41.551, 13.687], [41.186, 14.615], [40.788, 15.53],
    [40.359, 16.431], [39.903, 17.32], [39.426, 18.198], [38.935, 19.07], [38.439, 19.939], [37.943, 20.808], [37.45, 21.678], [36.96, 22.551],
    [36.47, 23.423], [35.977, 24.294], [35.479, 25.162], [34.974, 26.026], [34.462, 26.886], [33.946, 27.743], [33.424, 28.595], [32.891, 29.438],
    [32.339, 30.263], [31.758, 31.063], [31.148, 31.836], [30.517, 32.591], [29.683, 33.131], [28.837, 33.649], [27.969, 34.129], [27.077, 34.56],
    [26.16, 34.933], [25.22, 35.244], [24.262, 35.494], [23.289, 35.682], [22.305, 35.814], [21.313, 35.896], [20.318, 35.932], [19.322, 35.926],
    [18.33, 35.874], [17.346, 35.768], [16.38, 35.593], [15.442, 35.333], [14.545, 34.975], [13.703, 34.513], [12.923, 33.949], [12.211, 33.293],
    [11.564, 32.561], [10.975, 31.772], [10.43, 30.943], [9.915, 30.089], [9.417, 29.224], [8.763, 28.486], [8.11, 27.749], [7.145, 27.494],
    [6.167, 27.288], [5.188, 27.085], [4.208, 26.885], [3.227, 26.685], [2.248, 26.483], [1.269, 26.275], [0.291, 26.063], [-0.687, 25.846],
    [-1.664, 25.628], [-2.654, 25.487], [-3.645, 25.353], [-4.637, 25.231], [-5.631, 25.118], [-6.625, 25.01], [-7.618, 24.896], [-8.607, 24.762],
    [-9.56, 24.495], [-10.496, 24.229], [-11.416, 24.003], [-12.321, 23.812], [-13.215, 23.644], [-14.093, 23.514], [-14.947, 23.436], [-15.771, 23.42],
    [-16.559, 23.478], [-17.305, 23.616], [-18.004, 23.84], [-18.651, 24.154], [-19.244, 24.557], [-19.781, 25.045], [-20.265, 25.615], [-20.697, 26.257],
    [-21.082, 26.962], [-21.427, 27.72], [-21.738, 28.518], [-22.024, 29.344], [-22.293, 30.184], [-22.575, 30.992], [-22.881, 31.758], [-23.199, 32.502],
    [-23.538, 33.209], [-23.905, 33.867], [-24.306, 34.465], [-24.746, 34.995], [-25.228, 35.451], [-25.754, 35.829], [-26.326, 36.127], [-26.997, 36.21],
    [-27.671, 36.256], [-28.348, 36.241], [-29.027, 36.147], [-29.71, 35.965], [-30.404, 35.698], [-31.117, 35.356], [-31.856, 34.957], [-32.631, 34.535],
    [-33.448, 34.126], [-34.293, 33.745], [-35.153, 33.407], [-35.997, 33.058], [-36.8, 32.654], [-37.546, 32.171], [-38.229, 31.598],
    // Bogen nördlich um den Sonnwend-Feuerplatz (sonnwend.js) herum, mindestens 9 m Abstand zur Feuermitte
    [-38.902, 30.853], [-39.584, 30.116], [-40.294, 29.405], [-41.021, 28.712], [-41.778, 28.051], [-42.565, 27.428], [-43.367, 26.823], [-44.171, 26.222],
    [-44.986, 25.633], [-45.807, 25.055], [-46.607, 24.448], [-47.363, 23.787], [-48.092, 23.096], [-48.771, 22.357], [-49.37, 21.551], [-49.883, 20.687],
    [-50.319, 19.783], [-50.684, 18.847], [-50.974, 17.886], [-51.193, 16.906], [-51.346, 15.913], [-51.433, 14.913], [-51.444, 13.909], [-51.392, 12.906],
    [-51.288, 11.907], [-51.128, 10.916], [-50.906, 9.936], [-50.624, 8.972], [-50.264, 8.035], [-49.831, 7.129], [-49.367, 6.238], [-48.871, 5.365],
    [-48.337, 4.514], [-47.756, 3.695], [-47.198, 2.865], [-47.337, 1.915], [-47.305, 0.968], [-47.089, 0.022],
    [-46.985, -0.977], [-46.681, -1.976], [-46.198, -2.975], [-45.671, -3.96], [-45.434, -4.865], [-45.142, -5.77], [-44.824, -6.676], [-44.5, -7.587],
    [-44.193, -8.504], [-43.911, -9.431], [-43.67, -10.367], [-43.479, -11.313], [-43.35, -12.267], [-43.291, -13.224], [-43.302, -14.183], [-43.38, -15.141],
    [-43.517, -16.098], [-43.699, -17.053], [-43.916, -18.009], [-44.155, -18.965], [-44.413, -19.921], [-44.507, -20.906], [-44.502, -21.906], [-44.467, -22.906],
    [-44.164, -23.851], [-43.845, -24.791], [-43.51, -25.725], [-43.068, -26.614], [-42.61, -27.495], [-42.136, -28.37], [-41.497, -29.14], [-40.787, -29.844],
    [-40.078, -30.549], [-39.373, -31.259], [-38.675, -31.975], [-37.985, -32.699], [-37.302, -33.428], [-36.619, -34.155], [-35.925, -34.864], [-35.204, -35.533],
    [-34.444, -36.141], [-33.637, -36.668], [-32.784, -37.117], [-31.905, -37.515], [-30.925, -37.662], [-29.94, -37.792], [-28.95, -37.898], [-27.956, -37.987],
    [-26.96, -38.071], [-25.965, -38.163], [-24.973, -38.276], [-23.985, -38.417], [-23.004, -38.593], [-22.029, -38.805], [-21.063, -39.051], [-20.103, -39.327],
    [-19.149, -39.624], [-18.198, -39.933],
  ],
  // Café und Buchhandlung (village.js): x / z = Haus, fx / fz = Platz davor
  cafe: { x: 10.7649, z: -6.3535, r: 12.5, a: 5.75, fx: 7.8369, fz: -4.6253 },
  buchhandlung: { x: -10.919, z: -6.0848, r: 12.5, a: 3.65, fx: -7.949, fz: -4.4298 },
  // Eigenes Blockhaus (cabin.js): y = Bodenhöhe, door = vor der Tür, from = Start des Pfads am äußeren Ringweg, clear / bumps = freier Abstand und Unebenheit dort
  blockhaus: { x: -5.3, z: -47.9708, y: 0.0485, r: 48, deg: 262, rot: -0.0349, door: { x: -5.4431, z: -43.8733 }, from: { x: 0.9737, z: -27.883 }, clear: 7.165, bumps: 0.0971, pass: 0 },
  // Dorfkirche (church.js)
  kirche: { x: 21.1603, z: -29.1246, r: 36, deg: 306, rot: -0.6283, y: 0 },
  // Kota (kota.js) in der Senke vor dem Viadukt
  kota: { x: -63.7003, z: -35.7164, y: -1.1753, rot: 0.3714 },
  // Fasssauna (sauna.js): fx / fz = Blick zum Weg, start / end = beleuchteter Weg vom Ringweg
  sauna: { x: 31.8221, z: 23.3314, y: 0, rot: -2.4332, fx: -0.6507, fz: -0.7594, start: { x: 23.9722, z: 14.1697 }, end: { x: 30.2606, z: 21.5089 } },
  // Rentierherde (herd.js): Mitte der Weide neben der Kota
  herde: { x: -59.2003, z: -19.2164 },
  // Eisschnitzerei (icecarve.js) am Teichufer, fx / fz = Seite des Betrachters
  eisschnitzerei: { x: 7.4407, z: 35.8809, fx: 0.9388, fz: -0.3444 },
  // Eisstockbahn: hinteres Ende der Bahn (x0 / z0), side = auf welcher Seite des Teichs
  eisstockbahn: { x0: 12.7301, z0: 53.2818, side: -1 },
  // Weihnachtsladen „Nussknacker & Stern“ (weihnachtsladen.js), Front zur Dorfmitte; die Loipe führt hinten vorbei
  weihnachtsladen: { x: -40, z: 0 },
  // Sonnwendfeuer (sonnwend.js) neben dem Weihnachtsladen: Feuermitte x / z, r = freier Platz rundherum; Zuweg vom äußeren Ringweg (Winkel a) bis to, bow = Bauch
  sonnwend: { x: -42, z: 14.5, r: 7.5, weg: { a: 2.94, to: { x: -37.2, z: 11.4 }, bow: -0.8 } },
};
