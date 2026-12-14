// Original age-tiered selection; it is not a transcription of PEP textbook lists.
const HANZI_CURRICULUM_PINYIN = {
  '爸':'bà','爷':'yé','奶':'nǎi','妹':'mèi','羊':'yáng','兔':'tù','鸡':'jī',
  '鸭':'yā','鹅':'é','猪':'zhū','虎':'hǔ','夏':'xià','秋':'qiū','冬':'dōng',
  '雪':'xuě','蓝':'lán','绿':'lǜ','唱':'chàng','歌':'gē','跳':'tiào','舞':'wǔ',
  '帽':'mào','窗':'chuāng','桌':'zhuō','椅':'yǐ','瓜':'guā','菜':'cài','蛋':'dàn',
  '肉':'ròu','豆':'dòu','盐':'yán','鼻':'bí','纸':'zhǐ','桥':'qiáo','鹰':'yīng',
  '雾':'wù','霜':'shuāng','霞':'xiá','棋':'qí','琴':'qín','鼓':'gǔ','笛':'dí',
  '篮':'lán','赛':'sài','旗':'qí','塔':'tǎ','漂':'piāo','植':'zhí','冒':'mào',
  '泳':'yǒng','宽':'kuān','窄':'zhǎi'
};
const HANZI_CURRICULUM_EXCLUDED = new Set(Array.from(
  '政军战敌杀罪判刑审税帝皇党策抗犯警官府恐枪炮炸毒贪骗赔逮狱资股产贸委续施型紧绝察批群项限职速率效财竞谋血疫病疗癌暴伤险灾罚贼婚死亡患斯'
));
const HANZI_FOUNDATION_EXCLUDED = new Set(Array.from(
  '而于者意无所然尔尼伊佛伦奥俄鲁索邦哈勒性竞谋际企效续施型察批群项限职速率竟略洲射域核舰编艺阵控版授诺疑'
));
const HANZI_GRADE_ONE_PRIORITY = Array.from(
  '爸妈爷奶哥姐弟妹猫狗鸟鱼牛羊兔鸡鸭鹅猪虎夏秋冬雪蓝绿唱歌跳舞帽窗桌椅瓜菜蛋肉豆米饭油盐春风雨云花草木水火天地日月山石田土人手口足耳目鼻衣书包笔纸门车船桥路大中小你我他休林森尖看本苗问明好'
);
const HANZI_GRADE_TWO_PRIORITY = Array.from(
  '鹰雾露霜雷霞棋琴鼓笛篮赛跑旗楼塔港漂读写算种植树森节日冒险旅行城市公园游泳观察发现讨论帮助保护旁边左右高低远近重轻宽窄'
);

const hanziFrequencySource = window.CHAR_BANK;
const hanziFrequencyByCharacter = new Map(hanziFrequencySource.map(entry => [entry.c, entry]));
const eligibleHanzi = hanziFrequencySource.filter(entry => !HANZI_CURRICULUM_EXCLUDED.has(entry.c));

function makeHanziTier(priority, fallback, grade, count){
  const selected = new Set();
  const entries = [];
  for (const character of [...priority, ...fallback]){
    if (selected.has(character) || HANZI_CURRICULUM_EXCLUDED.has(character)) continue;
    selected.add(character);
    const source = hanziFrequencyByCharacter.get(character);
    entries.push({
      ...source, c:character, e:source ? source.e : '📖',
      py:source && source.py ? source.py : (HANZI_CURRICULUM_PINYIN[character] || ''),
      grade
    });
    if (entries.length === count) break;
  }
  if (entries.length !== count){
    throw new Error(`Hanzi curriculum grade ${grade} has ${entries.length} of ${count} characters`);
  }
  return entries;
}

const gradeOneCharacters = makeHanziTier(
  HANZI_GRADE_ONE_PRIORITY,
  eligibleHanzi.map(entry => entry.c),
  1,
  690
);
const gradeOneSet = new Set(gradeOneCharacters.map(entry => entry.c));
const gradeTwoCharacters = makeHanziTier(
  HANZI_GRADE_TWO_PRIORITY.filter(character => !gradeOneSet.has(character)),
  eligibleHanzi.map(entry => entry.c).filter(character => !gradeOneSet.has(character)),
  2,
  200
);
const foundationCharacters = gradeOneCharacters
  .filter(entry => !HANZI_FOUNDATION_EXCLUDED.has(entry.c))
  .slice(0, 500);
if (foundationCharacters.length !== 500){
  throw new Error(`Hanzi foundation has ${foundationCharacters.length} of 500 characters`);
}
const foundationSet = new Set(foundationCharacters.map(entry => entry.c));
const extensionCharacters = [
  ...gradeOneCharacters.filter(entry => !foundationSet.has(entry.c)),
  ...gradeTwoCharacters
];

window.CHAR_BANK_BY_GRADE = {1:gradeOneCharacters, 2:gradeTwoCharacters};
window.CHAR_BANK_BY_LEVEL = {1:foundationCharacters, 2:extensionCharacters};
window.CHAR_BANK = [...gradeOneCharacters, ...gradeTwoCharacters];
