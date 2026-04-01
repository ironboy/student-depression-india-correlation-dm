// Korrelationsanalys: Sömn, ålder och depression

addMdToPage(`
## Korrelationsanalys: Sömn, ålder och depression
Vi undersöker om **sömn** och **ålder** är oberoende orsaksvariabler till **depression** bland studenter,
eller om ålder är en bakomliggande variabel (*confounding variable*).

Metoden bygger på att jämföra *parvisa korrelationer* med *partiell korrelation*
(där vi kontrollerar för ålder), samt **chi-kvadrattest** som är bättre anpassat
för kategoriska data. Om sambandet sömn↔depression kvarstår efter kontroll för
ålder tyder det på att sömn har en egen, oberoende effekt.
`);

// Dropdown för könsfiltrering
let gender = addDropdown('Filtrera på kön:', ['Alla', 'Male', 'Female']);

// Hämta data
dbQuery.use('student-depression');
let query = gender === 'Alla'
  ? "SELECT age, sleepDuration, depression FROM student_depression WHERE sleepDuration != 'Others'"
  : `SELECT age, sleepDuration, depression FROM student_depression WHERE sleepDuration != 'Others' AND gender = '${gender}'`;
let data = await dbQuery(query);

// Omvandla text till siffror
const sleepMap = {
  '1. Less than 5 hours': 1,
  '2. 5-6 hours': 2,
  '3. 7-8 hours': 3,
  '4. More than 8 hours': 4
};

let alderArr = [];
let somnArr = [];
let depressionArr = [];

for (let row of data) {
  let somnVal = sleepMap[row.sleepDuration];
  if (somnVal === undefined) { continue; }
  alderArr.push(row.age);
  somnArr.push(somnVal);
  depressionArr.push(row.depression === 'Yes' ? 1 : 0);
}

addMdToPage(`
### Datamängd
Antal observationer (efter filtrering): **${alderArr.length}**
`);

// Parvisa korrelationer
let rAlderDep = s.sampleCorrelation(alderArr, depressionArr);
let rSomnDep = s.sampleCorrelation(somnArr, depressionArr);
let rAlderSomn = s.sampleCorrelation(alderArr, somnArr);

addMdToPage(`
### Parvisa korrelationer (Pearsons r)
**OBS:** Depression är en binär variabel (ja/nej) och sömnkategorierna är ordinaldata.
Pearsons r tenderar att ge låga värden för sådan data, även om ett verkligt samband
finns. Därför kompletterar vi nedan med **chi-kvadrattest** som är bättre anpassat
för kategoriska variabler.
`);

tableFromData({
  data: [
    { Par: 'Ålder ↔ Depression', 'Pearsons r': rAlderDep.toFixed(4) },
    { Par: 'Sömn ↔ Depression', 'Pearsons r': rSomnDep.toFixed(4) },
    { Par: 'Ålder ↔ Sömn', 'Pearsons r': rAlderSomn.toFixed(4) }
  ],
  columnNames: ['Par', 'Pearsons r']
});

// Chi-kvadrattest: Sömn × Depression (med stdLib)
let somnKatLista = ['1. Less than 5 hours', '2. 5-6 hours', '3. 7-8 hours', '4. More than 8 hours'];

// Kontigenstabell: sömn × depression
let kontigenstabell = somnKatLista.map(kat => {
  let grupp = data.filter(d => d.sleepDuration === kat);
  let dep = grupp.filter(d => d.depression === 'Yes').length;
  let ejDep = grupp.length - dep;
  return [ejDep, dep];
});

let chiResult = stdLib.stats.chi2test(kontigenstabell);
let chiSignifikant = chiResult.rejected;

addMdToPage(`
### Chi-kvadrattest: Sömn × Depression
Chi-kvadrattestet undersöker om det finns ett **statistiskt signifikant samband**
mellan sömnkategori och depression. Till skillnad från Pearsons r är detta test
anpassat för kategoriska variabler.
`);

// Visa kontigenstabellen
let kontingensData = somnKatLista.map((kat, i) => ({
  Sömnkategori: kat.replace(/^\d\.\s*/, ''),
  'Ej deprimerade': kontigenstabell[i][0],
  'Deprimerade': kontigenstabell[i][1],
  'Totalt': kontigenstabell[i][0] + kontigenstabell[i][1]
}));

tableFromData({
  data: kontingensData,
  columnNames: ['Sömnkategori', 'Ej deprimerade', 'Deprimerade', 'Totalt']
});

addMdToPage(`
**Resultat:** χ² = **${chiResult.statistic.toFixed(2)}**, df = **${chiResult.df}**, p-värde = **${chiResult.pValue.toFixed(6)}**

${chiSignifikant
    ? `Testet visar att sambandet mellan sömn och depression är **statistiskt signifikant** (p < ${chiResult.alpha}). Sömnkategori och depression är alltså *inte* oberoende av varandra.`
    : `Testet kan *inte* påvisa ett statistiskt signifikant samband mellan sömn och depression (p ≥ ${chiResult.alpha}).`}
`);

// Chi-kvadrattest per åldersgrupp (stratifierat test)
function aldersgruppFn(age) {
  if (age <= 21) { return '18-21'; }
  if (age <= 25) { return '22-25'; }
  if (age <= 29) { return '26-29'; }
  return '30+';
}

let chiPerAlder = ['18-21', '22-25', '26-29', '30+'].map(ag => {
  let grupperadData = data.filter(d => aldersgruppFn(d.age) === ag);
  let tabell = somnKatLista.map(kat => {
    let grupp = grupperadData.filter(d => d.sleepDuration === kat);
    let dep = grupp.filter(d => d.depression === 'Yes').length;
    let ejDep = grupp.length - dep;
    return [ejDep, dep];
  });
  let res = stdLib.stats.chi2test(tabell);
  return {
    Åldersgrupp: ag,
    'χ²': res.statistic.toFixed(2),
    'df': res.df,
    'p-värde': res.pValue.toFixed(6),
    'Signifikant (p<0.05)': res.rejected ? 'Ja' : 'Nej',
    'Antal obs.': grupperadData.length
  };
});

addMdToPage(`
### Stratifierat chi-kvadrattest (per åldersgrupp)
Om sambandet sömn↔depression är signifikant *inom* varje åldersgrupp tyder det på
att sömn har en egen effekt oberoende av ålder (samma logik som partiell korrelation,
men anpassat för kategorisk data).
`);

tableFromData({
  data: chiPerAlder,
  columnNames: ['Åldersgrupp', 'χ²', 'df', 'p-värde', 'Signifikant (p<0.05)', 'Antal obs.']
});

// Partiell korrelation
function partialCorrelation(x, y, z) {
  const rXY = s.sampleCorrelation(x, y);
  const rXZ = s.sampleCorrelation(x, z);
  const rYZ = s.sampleCorrelation(y, z);
  return (rXY - rXZ * rYZ) / Math.sqrt((1 - rXZ ** 2) * (1 - rYZ ** 2));
}

let rPartial = partialCorrelation(somnArr, depressionArr, alderArr);
let kvarstaendeProcent = rSomnDep !== 0 ? Math.abs(rPartial / rSomnDep) * 100 : 0;

addMdToPage(`
### Sammanställning: Partiell korrelation och chi-kvadrat
`);

tableFromData({
  data: [
    {
      Mått: 'Ursprunglig korrelation (sömn ↔ depression)',
      Värde: rSomnDep.toFixed(4)
    },
    {
      Mått: 'Partiell korrelation (kontrollerat för ålder)',
      Värde: rPartial.toFixed(4)
    },
    {
      Mått: 'Andel korrelation som kvarstår',
      Värde: kvarstaendeProcent.toFixed(1) + ' %'
    },
    {
      Mått: 'Chi-kvadrat (sömn × depression)',
      Värde: 'χ² = ' + chiResult.statistic.toFixed(2) + ', p = ' + chiResult.pValue.toFixed(6) + (chiSignifikant ? ' (signifikant)' : ' (ej signifikant)')
    }
  ],
  columnNames: ['Mått', 'Värde']
});

// Diagram 1: Depression per sömnkategori
let somnGrupper = {};
for (let row of data) {
  let kat = row.sleepDuration;
  if (!sleepMap[kat]) { continue; }
  if (!somnGrupper[kat]) { somnGrupper[kat] = { total: 0, deprimerade: 0 }; }
  somnGrupper[kat].total++;
  if (row.depression === 'Yes') { somnGrupper[kat].deprimerade++; }
}

let chartData1 = Object.keys(sleepMap).map(kat => ({
  Sömnkategori: kat.replace(/^\d\.\s*/, ''),
  'Andel deprimerade (%)': somnGrupper[kat]
    ? +(somnGrupper[kat].deprimerade / somnGrupper[kat].total * 100).toFixed(1)
    : 0
}));

addMdToPage(`
### Diagram: Andel deprimerade per sömnkategori
`);

drawGoogleChart({
  type: 'ColumnChart',
  data: makeChartFriendly(chartData1, 'Sömnkategori', 'Andel deprimerade (%)'),
  options: {
    title: 'Andel deprimerade per sömnkategori',
    height: 400,
    vAxis: { title: 'Andel deprimerade (%)', minValue: 0 },
    hAxis: { title: 'Sömnkategori' },
    legend: 'none',
    chartArea: { left: 80, right: 20 }
  }
});

// Diagram 2: Depression per sömnkategori, uppdelat per åldersgrupp
let grupperad = {};
let somnKategorier = Object.keys(sleepMap);
let aldersGrupper = ['18-21', '22-25', '26-29', '30+'];

for (let row of data) {
  let kat = row.sleepDuration;
  if (!sleepMap[kat]) { continue; }
  let ag = aldersgruppFn(row.age);
  let key = kat + '|' + ag;
  if (!grupperad[key]) { grupperad[key] = { total: 0, deprimerade: 0 }; }
  grupperad[key].total++;
  if (row.depression === 'Yes') { grupperad[key].deprimerade++; }
}

// Bygg data för grupperat diagram: varje rad = sömnkategori, kolumner = åldersgrupper
let chartData2 = somnKategorier.map(kat => {
  let rad = { Sömnkategori: kat.replace(/^\d\.\s*/, '') };
  for (let ag of aldersGrupper) {
    let key = kat + '|' + ag;
    let g = grupperad[key];
    rad[ag] = g && g.total > 0 ? +(g.deprimerade / g.total * 100).toFixed(1) : 0;
  }
  return rad;
});

addMdToPage(`
### Diagram: Andel deprimerade per sömnkategori och åldersgrupp
Detta diagram visar den visuella versionen av partiell korrelation. Om staplarna
skiljer sig åt *inom* varje åldersgrupp tyder det på att sömn har en egen effekt
oberoende av ålder.
`);

drawGoogleChart({
  type: 'ColumnChart',
  data: makeChartFriendly(chartData2, 'Sömnkategori', '18-21', '22-25', '26-29', '30+'),
  options: {
    title: 'Andel deprimerade per sömnkategori och åldersgrupp',
    height: 450,
    vAxis: { title: 'Andel deprimerade (%)', minValue: 0 },
    hAxis: { title: 'Sömnkategori' },
    chartArea: { left: 80, right: 20 },
    isStacked: false
  }
});

// Tolkning
let tolkningRiktning = rSomnDep < 0 ? 'negativ' : 'positiv';
let styrka = Math.abs(rSomnDep) < 0.1 ? 'mycket svag'
  : Math.abs(rSomnDep) < 0.3 ? 'svag'
    : Math.abs(rSomnDep) < 0.5 ? 'måttlig'
      : 'stark';

let forandring = kvarstaendeProcent > 90 ? 'i stort sett oförändrad'
  : kvarstaendeProcent > 70 ? 'något reducerad'
    : kvarstaendeProcent > 50 ? 'märkbart reducerad'
      : 'kraftigt reducerad';

let antalSignifikanta = chiPerAlder.filter(r => r['Signifikant (p<0.05)'] === 'Ja').length;

addMdToPage(`
### Tolkning av resultaten

**Pearsons r (parvisa korrelationer):**
- Korrelationen mellan sömn och depression är **${styrka}** och **${tolkningRiktning}** (r = ${rSomnDep.toFixed(4)}).
  De låga r-värdena beror till stor del på att depression är **binär** (ja/nej) – Pearsons r
  är inte optimalt för sådan data och tenderar att underskatta sambandets styrka.
- Korrelationen mellan ålder och depression är r = ${rAlderDep.toFixed(4)}.
- Korrelationen mellan ålder och sömn är r = ${rAlderSomn.toFixed(4)}.

**Chi-kvadrattest (bättre anpassat för kategorisk data):**
- Chi-kvadrattestet visar att sambandet sömn↔depression är **${chiSignifikant ? 'statistiskt signifikant' : 'ej statistiskt signifikant'}**
  (χ² = ${chiResult.statistic.toFixed(2)}, df = ${chiResult.df}, p = ${chiResult.pValue.toFixed(6)}).
- I det stratifierade testet (per åldersgrupp) är sambandet signifikant i **${antalSignifikanta} av 4** åldersgrupper.
  ${antalSignifikanta >= 3
    ? 'Detta stärker slutsatsen att sömn har en **egen effekt på depression oberoende av ålder**.'
    : antalSignifikanta >= 1
      ? 'Sambandet kvarstår i vissa åldersgrupper, vilket tyder på att sömn har en **delvis oberoende effekt**.'
      : 'Sambandet försvinner inom åldersgrupperna, vilket tyder på att **ålder kan vara en confounding variable**.'}

**Partiell korrelation:**
- När vi kontrollerar för ålder är korrelationen sömn↔depression **${forandring}**
  (från r = ${rSomnDep.toFixed(4)} till r = ${rPartial.toFixed(4)}, ${kvarstaendeProcent.toFixed(1)} % kvarstår).
- ${kvarstaendeProcent > 80
    ? 'Detta tyder på att **ålder inte är en viktig confounding variable** – sömnens samband med depression verkar vara oberoende av ålder.'
    : kvarstaendeProcent > 50
      ? 'Ålder förklarar en del av sambandet, men **sömn har fortfarande en egen koppling till depression** även efter kontroll för ålder.'
      : '**Ålder verkar vara en viktig bakomliggande variabel** som förklarar en stor del av det observerade sambandet mellan sömn och depression.'}
- Notera att r-värdena är låga p.g.a. den binära dataskalan – chi-kvadrattestet ovan
  ger en mer tillförlitlig bild av sambandets styrka.

**Viktigt att komma ihåg:**
Korrelation och statistiska test innebär inte kausalitet. Även om vi kan visa att sömn
har ett samband med depression oberoende av ålder, kan det finnas andra bakomliggande
variabler (t.ex. akademisk press, ekonomisk stress) som vi inte kontrollerat för.
En fullständig kausalanalys kräver experimentell design.
`);
