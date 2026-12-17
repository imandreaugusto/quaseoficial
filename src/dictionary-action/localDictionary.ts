import type { DictionaryExample } from './types';

export interface LocalDictionaryEntry {
  word: string;
  translations: string[];
  partOfSpeech: string;
  ipa?: string;
  examples: DictionaryExample[];
  source?: 'open';
}

export type DictionarySearchDirection = 'en-pt' | 'pt-en';

export interface LocalDictionaryMatch {
  entry: LocalDictionaryEntry;
  direction: DictionarySearchDirection;
  distance: number;
  matchType: 'exact' | 'partial' | 'fuzzy';
}

const words: LocalDictionaryEntry[] = [
  { word: 'excellent', translations: ['excelente', 'ótimo', 'ótima'], partOfSpeech: 'Adjetivo', ipa: '/ˈeksələnt/', examples: [{ sentence: 'Your presentation was excellent.', translation: 'Sua apresentação foi excelente.' }] },
  { word: 'good', translations: ['bom', 'boa', 'bem'], partOfSpeech: 'Adjetivo / advérbio', ipa: '/ɡʊd/', examples: [{ sentence: 'That is a good idea.', translation: 'Essa é uma boa ideia.' }] },
  { word: 'great', translations: ['ótimo', 'ótima', 'excelente', 'grande'], partOfSpeech: 'Adjetivo', ipa: '/ɡreɪt/', examples: [{ sentence: 'We had a great time.', translation: 'Nós nos divertimos muito.' }] },
  { word: 'bad', translations: ['ruim', 'mau', 'má'], partOfSpeech: 'Adjetivo', ipa: '/bæd/', examples: [{ sentence: 'The weather is bad today.', translation: 'O tempo está ruim hoje.' }] },
  { word: 'beautiful', translations: ['bonito', 'bonita', 'lindo', 'linda'], partOfSpeech: 'Adjetivo', ipa: '/ˈbjuːtɪfəl/', examples: [{ sentence: 'The city is beautiful at night.', translation: 'A cidade é linda à noite.' }] },
  { word: 'handsome', translations: ['bonito', 'atraente'], partOfSpeech: 'Adjetivo', ipa: '/ˈhænsəm/', examples: [] },
  { word: 'happy', translations: ['feliz', 'contente'], partOfSpeech: 'Adjetivo', ipa: '/ˈhæpi/', examples: [{ sentence: 'I am happy to help.', translation: 'Fico feliz em ajudar.' }] },
  { word: 'sad', translations: ['triste'], partOfSpeech: 'Adjetivo', ipa: '/sæd/', examples: [] },
  { word: 'tired', translations: ['cansado', 'cansada'], partOfSpeech: 'Adjetivo', ipa: '/ˈtaɪərd/', examples: [{ sentence: 'I am tired after work.', translation: 'Estou cansado depois do trabalho.' }] },
  { word: 'busy', translations: ['ocupado', 'ocupada'], partOfSpeech: 'Adjetivo', ipa: '/ˈbɪzi/', examples: [{ sentence: 'Are you busy right now?', translation: 'Você está ocupado agora?' }] },
  { word: 'easy', translations: ['fácil', 'simples'], partOfSpeech: 'Adjetivo', ipa: '/ˈiːzi/', examples: [{ sentence: 'The first question was easy.', translation: 'A primeira pergunta foi fácil.' }] },
  { word: 'difficult', translations: ['difícil', 'complicado', 'complicada'], partOfSpeech: 'Adjetivo', ipa: '/ˈdɪfɪkəlt/', examples: [] },
  { word: 'important', translations: ['importante'], partOfSpeech: 'Adjetivo', ipa: '/ɪmˈpɔːrtənt/', examples: [] },
  { word: 'interesting', translations: ['interessante'], partOfSpeech: 'Adjetivo', ipa: '/ˈɪntrəstɪŋ/', examples: [{ sentence: 'That is an interesting question.', translation: 'Essa é uma pergunta interessante.' }] },
  { word: 'boring', translations: ['chato', 'chata', 'entediante'], partOfSpeech: 'Adjetivo', ipa: '/ˈbɔːrɪŋ/', examples: [] },
  { word: 'expensive', translations: ['caro', 'cara'], partOfSpeech: 'Adjetivo', ipa: '/ɪkˈspensɪv/', examples: [] },
  { word: 'cheap', translations: ['barato', 'barata'], partOfSpeech: 'Adjetivo', ipa: '/tʃiːp/', examples: [] },
  { word: 'free', translations: ['grátis', 'livre'], partOfSpeech: 'Adjetivo', ipa: '/friː/', examples: [{ sentence: 'The museum is free on Sundays.', translation: 'O museu é grátis aos domingos.' }] },
  { word: 'ready', translations: ['pronto', 'pronta', 'preparado', 'preparada'], partOfSpeech: 'Adjetivo', ipa: '/ˈredi/', examples: [] },
  { word: 'available', translations: ['disponível', 'livre'], partOfSpeech: 'Adjetivo', ipa: '/əˈveɪləbəl/', examples: [{ sentence: 'Are you available tomorrow?', translation: 'Você está disponível amanhã?' }] },
  { word: 'close', translations: ['perto', 'próximo', 'próxima', 'fechar'], partOfSpeech: 'Adjetivo / verbo', ipa: '/kloʊs/ · /kloʊz/', examples: [{ sentence: 'The hotel is close to the station.', translation: 'O hotel fica perto da estação.' }] },
  { word: 'awkward', translations: ['constrangedor', 'constrangedora', 'desconfortável', 'desajeitado', 'desajeitada'], partOfSpeech: 'Adjetivo', ipa: '/ˈɔːkwərd/', examples: [{ sentence: 'It was an awkward moment.', translation: 'Foi um momento constrangedor.' }] },
  { word: 'embarrassed', translations: ['com vergonha', 'envergonhado', 'envergonhada'], partOfSpeech: 'Adjetivo', ipa: '/ɪmˈbærəst/', examples: [{ sentence: 'I felt embarrassed about the mistake.', translation: 'Fiquei com vergonha do erro.' }] },
  { word: 'excited', translations: ['animado', 'animada', 'empolgado', 'empolgada'], partOfSpeech: 'Adjetivo', ipa: '/ɪkˈsaɪtɪd/', examples: [] },
  { word: 'worried', translations: ['preocupado', 'preocupada'], partOfSpeech: 'Adjetivo', ipa: '/ˈwɜːrid/', examples: [] },
  { word: 'proud', translations: ['orgulhoso', 'orgulhosa'], partOfSpeech: 'Adjetivo', ipa: '/praʊd/', examples: [] },
  { word: 'safe', translations: ['seguro', 'segura', 'a salvo'], partOfSpeech: 'Adjetivo', ipa: '/seɪf/', examples: [{ sentence: 'Is it safe to walk here?', translation: 'É seguro caminhar por aqui?' }] },
  { word: 'kind', translations: ['gentil', 'bondoso', 'bondosa', 'tipo', 'espécie'], partOfSpeech: 'Adjetivo / substantivo', ipa: '/kaɪnd/', examples: [{ sentence: 'That was very kind of you.', translation: 'Foi muito gentil da sua parte.' }] },
  { word: 'right', translations: ['certo', 'correto', 'direita'], partOfSpeech: 'Adjetivo / substantivo', ipa: '/raɪt/', examples: [] },
  { word: 'wrong', translations: ['errado', 'errada', 'incorreto', 'incorreta'], partOfSpeech: 'Adjetivo', ipa: '/rɔːŋ/', examples: [] },
  { word: 'early', translations: ['cedo', 'adiantado', 'adiantada'], partOfSpeech: 'Advérbio / adjetivo', ipa: '/ˈɜːrli/', examples: [] },
  { word: 'late', translations: ['tarde', 'atrasado', 'atrasada'], partOfSpeech: 'Advérbio / adjetivo', ipa: '/leɪt/', examples: [] },
  { word: 'delicious', translations: ['delicioso', 'deliciosa', 'muito gostoso', 'muito gostosa'], partOfSpeech: 'Adjetivo', ipa: '/dɪˈlɪʃəs/', examples: [{ sentence: 'This soup is delicious.', translation: 'Esta sopa está deliciosa.' }] },
  { word: 'hungry', translations: ['com fome'], partOfSpeech: 'Adjetivo', ipa: '/ˈhʌŋɡri/', examples: [{ sentence: 'I am hungry. Let us find a restaurant.', translation: 'Estou com fome. Vamos procurar um restaurante.' }] },
  { word: 'thirsty', translations: ['com sede'], partOfSpeech: 'Adjetivo', ipa: '/ˈθɜːrsti/', examples: [] },
  { word: 'healthy', translations: ['saudável'], partOfSpeech: 'Adjetivo', ipa: '/ˈhelθi/', examples: [] },
  { word: 'confident', translations: ['confiante', 'seguro', 'segura'], partOfSpeech: 'Adjetivo', ipa: '/ˈkɑːnfɪdənt/', examples: [] },
  { word: 'actually', translations: ['na verdade', 'de fato', 'realmente'], partOfSpeech: 'Advérbio', ipa: '/ˈæktʃuəli/', examples: [{ sentence: 'I actually enjoyed the meeting.', translation: 'Na verdade, eu gostei da reunião.' }] },
  { word: 'eventually', translations: ['por fim', 'com o tempo', 'finalmente'], partOfSpeech: 'Advérbio', ipa: '/ɪˈventʃuəli/', examples: [{ sentence: 'We eventually found the hotel.', translation: 'Por fim, encontramos o hotel.' }] },
  { word: 'pretend', translations: ['fingir', 'fazer de conta'], partOfSpeech: 'Verbo', ipa: '/prɪˈtend/', examples: [{ sentence: 'Let us pretend we are on vacation.', translation: 'Vamos fingir que estamos de férias.' }] },
  { word: 'intend', translations: ['pretender', 'ter a intenção de'], partOfSpeech: 'Verbo', ipa: '/ɪnˈtend/', examples: [{ sentence: 'I intend to call her tomorrow.', translation: 'Pretendo ligar para ela amanhã.' }] },
  { word: 'currently', translations: ['atualmente', 'no momento'], partOfSpeech: 'Advérbio', ipa: '/ˈkɜːrəntli/', examples: [] },
  { word: 'maybe', translations: ['talvez'], partOfSpeech: 'Advérbio', ipa: '/ˈmeɪbi/', examples: [] },
  { word: 'probably', translations: ['provavelmente'], partOfSpeech: 'Advérbio', ipa: '/ˈprɑːbəbli/', examples: [] },
  { word: 'almost', translations: ['quase'], partOfSpeech: 'Advérbio', ipa: '/ˈɔːlmoʊst/', examples: [] },
  { word: 'still', translations: ['ainda', 'mesmo assim'], partOfSpeech: 'Advérbio', ipa: '/stɪl/', examples: [] },
  { word: 'already', translations: ['já'], partOfSpeech: 'Advérbio', ipa: '/ɔːlˈredi/', examples: [] },
  { word: 'need', translations: ['precisar', 'necessitar'], partOfSpeech: 'Verbo', ipa: '/niːd/', examples: [{ sentence: 'I need a little more time.', translation: 'Preciso de um pouco mais de tempo.' }] },
  { word: 'want', translations: ['querer'], partOfSpeech: 'Verbo', ipa: '/wɑːnt/', examples: [{ sentence: 'What do you want to eat?', translation: 'O que você quer comer?' }] },
  { word: 'like', translations: ['gostar', 'como', 'parecido'], partOfSpeech: 'Verbo / preposição', ipa: '/laɪk/', examples: [{ sentence: 'I like learning new words.', translation: 'Gosto de aprender palavras novas.' }] },
  { word: 'love', translations: ['amar', 'adorar', 'amor'], partOfSpeech: 'Verbo / substantivo', ipa: '/lʌv/', examples: [] },
  { word: 'hate', translations: ['odiar', 'detestar'], partOfSpeech: 'Verbo', ipa: '/heɪt/', examples: [] },
  { word: 'know', translations: ['saber', 'conhecer'], partOfSpeech: 'Verbo', ipa: '/noʊ/', examples: [{ sentence: 'Do you know the answer?', translation: 'Você sabe a resposta?' }] },
  { word: 'understand', translations: ['entender', 'compreender'], partOfSpeech: 'Verbo', ipa: '/ˌʌndərˈstænd/', examples: [{ sentence: 'I understand what you mean.', translation: 'Entendo o que você quer dizer.' }] },
  { word: 'speak', translations: ['falar'], partOfSpeech: 'Verbo', ipa: '/spiːk/', examples: [{ sentence: 'Do you speak English?', translation: 'Você fala inglês?' }] },
  { word: 'learn', translations: ['aprender'], partOfSpeech: 'Verbo', ipa: '/lɜːrn/', examples: [{ sentence: 'I learn something new every day.', translation: 'Aprendo algo novo todos os dias.' }] },
  { word: 'teach', translations: ['ensinar', 'dar aula'], partOfSpeech: 'Verbo', ipa: '/tiːtʃ/', examples: [] },
  { word: 'ask', translations: ['perguntar', 'pedir'], partOfSpeech: 'Verbo', ipa: '/æsk/', examples: [{ sentence: 'Can I ask you a question?', translation: 'Posso fazer uma pergunta?' }] },
  { word: 'answer', translations: ['responder', 'resposta'], partOfSpeech: 'Verbo / substantivo', ipa: '/ˈænsər/', examples: [] },
  { word: 'help', translations: ['ajudar', 'ajuda'], partOfSpeech: 'Verbo / substantivo', ipa: '/help/', examples: [{ sentence: 'Could you help me, please?', translation: 'Você poderia me ajudar, por favor?' }] },
  { word: 'wait', translations: ['esperar', 'aguardar'], partOfSpeech: 'Verbo', ipa: '/weɪt/', examples: [{ sentence: 'Please wait a moment.', translation: 'Por favor, espere um momento.' }] },
  { word: 'find', translations: ['encontrar', 'achar'], partOfSpeech: 'Verbo', ipa: '/faɪnd/', examples: [] },
  { word: 'look for', translations: ['procurar', 'buscar'], partOfSpeech: 'Verbo frasal', ipa: '/lʊk fɔːr/', examples: [{ sentence: 'I am looking for the train station.', translation: 'Estou procurando a estação de trem.' }] },
  { word: 'meet', translations: ['encontrar', 'conhecer', 'reunir-se'], partOfSpeech: 'Verbo', ipa: '/miːt/', examples: [{ sentence: 'It is nice to meet you.', translation: 'É um prazer conhecer você.' }] },
  { word: 'leave', translations: ['sair', 'partir', 'deixar'], partOfSpeech: 'Verbo', ipa: '/liːv/', examples: [] },
  { word: 'arrive', translations: ['chegar'], partOfSpeech: 'Verbo', ipa: '/əˈraɪv/', examples: [] },
  { word: 'travel', translations: ['viajar', 'viagem'], partOfSpeech: 'Verbo / substantivo', ipa: '/ˈtrævəl/', examples: [{ sentence: 'We travel by train when we can.', translation: 'Nós viajamos de trem quando podemos.' }] },
  { word: 'work', translations: ['trabalhar', 'trabalho', 'funcionar'], partOfSpeech: 'Verbo / substantivo', ipa: '/wɜːrk/', examples: [{ sentence: 'I work from home on Fridays.', translation: 'Trabalho de casa às sextas-feiras.' }] },
  { word: 'remember', translations: ['lembrar', 'recordar'], partOfSpeech: 'Verbo', ipa: '/rɪˈmembər/', examples: [] },
  { word: 'forget', translations: ['esquecer'], partOfSpeech: 'Verbo', ipa: '/fərˈɡet/', examples: [] },
  { word: 'expect', translations: ['esperar', 'ter expectativa'], partOfSpeech: 'Verbo', ipa: '/ɪkˈspekt/', examples: [] },
  { word: 'hope', translations: ['esperar', 'ter esperança', 'esperança'], partOfSpeech: 'Verbo / substantivo', ipa: '/hoʊp/', examples: [] },
  { word: 'try', translations: ['tentar', 'experimentar'], partOfSpeech: 'Verbo', ipa: '/traɪ/', examples: [] },
  { word: 'miss', translations: ['sentir falta', 'perder', 'errar'], partOfSpeech: 'Verbo', ipa: '/mɪs/', examples: [{ sentence: 'I miss my family.', translation: 'Sinto falta da minha família.' }] },
  { word: 'choose', translations: ['escolher'], partOfSpeech: 'Verbo', ipa: '/tʃuːz/', examples: [] },
  { word: 'pay', translations: ['pagar'], partOfSpeech: 'Verbo', ipa: '/peɪ/', examples: [{ sentence: 'Can I pay by card?', translation: 'Posso pagar com cartão?' }] },
  { word: 'buy', translations: ['comprar'], partOfSpeech: 'Verbo', ipa: '/baɪ/', examples: [] },
  { word: 'friend', translations: ['amigo', 'amiga'], partOfSpeech: 'Substantivo', ipa: '/frend/', examples: [{ sentence: 'My friend lives nearby.', translation: 'Meu amigo mora aqui perto.' }] },
  { word: 'family', translations: ['família'], partOfSpeech: 'Substantivo', ipa: '/ˈfæməli/', examples: [] },
  { word: 'house', translations: ['casa', 'moradia'], partOfSpeech: 'Substantivo', ipa: '/haʊs/', examples: [{ sentence: 'Their house is near the park.', translation: 'A casa deles fica perto do parque.' }] },
  { word: 'home', translations: ['lar', 'casa'], partOfSpeech: 'Substantivo / advérbio', ipa: '/hoʊm/', examples: [{ sentence: 'I am going home now.', translation: 'Estou indo para casa agora.' }] },
  { word: 'food', translations: ['comida', 'alimento'], partOfSpeech: 'Substantivo', ipa: '/fuːd/', examples: [] },
  { word: 'water', translations: ['água'], partOfSpeech: 'Substantivo', ipa: '/ˈwɔːtər/', examples: [{ sentence: 'Could I have some water?', translation: 'Eu poderia tomar um pouco de água?' }] },
  { word: 'time', translations: ['tempo', 'hora', 'vez'], partOfSpeech: 'Substantivo', ipa: '/taɪm/', examples: [] },
  { word: 'money', translations: ['dinheiro'], partOfSpeech: 'Substantivo', ipa: '/ˈmʌni/', examples: [] },
  { word: 'job', translations: ['emprego', 'trabalho', 'cargo'], partOfSpeech: 'Substantivo', ipa: '/dʒɑːb/', examples: [] },
  { word: 'meeting', translations: ['reunião', 'encontro'], partOfSpeech: 'Substantivo', ipa: '/ˈmiːtɪŋ/', examples: [{ sentence: 'The meeting starts at nine.', translation: 'A reunião começa às nove.' }] },
  { word: 'question', translations: ['pergunta', 'questão'], partOfSpeech: 'Substantivo', ipa: '/ˈkwestʃən/', examples: [] },
  { word: 'word', translations: ['palavra'], partOfSpeech: 'Substantivo', ipa: '/wɜːrd/', examples: [] },
  { word: 'place', translations: ['lugar', 'local'], partOfSpeech: 'Substantivo / verbo', ipa: '/pleɪs/', examples: [] },
  { word: 'trip', translations: ['viagem', 'passeio'], partOfSpeech: 'Substantivo', ipa: '/trɪp/', examples: [] },
  { word: 'airport', translations: ['aeroporto'], partOfSpeech: 'Substantivo', ipa: '/ˈerpɔːrt/', examples: [{ sentence: 'The airport is thirty minutes away.', translation: 'O aeroporto fica a trinta minutos.' }] },
  { word: 'hotel', translations: ['hotel'], partOfSpeech: 'Substantivo', ipa: '/hoʊˈtel/', examples: [] },
  { word: 'ticket', translations: ['passagem', 'ingresso', 'bilhete'], partOfSpeech: 'Substantivo', ipa: '/ˈtɪkɪt/', examples: [] },
  { word: 'luggage', translations: ['bagagem', 'malas'], partOfSpeech: 'Substantivo', ipa: '/ˈlʌɡɪdʒ/', examples: [] },
  { word: 'bathroom', translations: ['banheiro', 'casa de banho'], partOfSpeech: 'Substantivo', ipa: '/ˈbæθruːm/', examples: [{ sentence: 'Excuse me, where is the bathroom?', translation: 'Com licença, onde fica o banheiro?' }] },
  { word: 'restaurant', translations: ['restaurante'], partOfSpeech: 'Substantivo', ipa: '/ˈrestərɑːnt/', examples: [] },
  { word: 'menu', translations: ['cardápio', 'menu'], partOfSpeech: 'Substantivo', ipa: '/ˈmenjuː/', examples: [] },
  { word: 'bill', translations: ['conta', 'fatura', 'nota'], partOfSpeech: 'Substantivo', ipa: '/bɪl/', examples: [{ sentence: 'Could we have the bill, please?', translation: 'Poderíamos receber a conta, por favor?' }] },
  { word: 'passport', translations: ['passaporte'], partOfSpeech: 'Substantivo', ipa: '/ˈpæspɔːrt/', examples: [] },
  { word: 'thank you', translations: ['obrigado', 'obrigada', 'agradeço'], partOfSpeech: 'Expressão', ipa: '/ˈθæŋk juː/', examples: [{ sentence: 'Thank you for your help.', translation: 'Obrigado pela sua ajuda.' }] },
  { word: 'excuse me', translations: ['com licença', 'desculpe'], partOfSpeech: 'Expressão', ipa: '/ɪkˈskjuːz miː/', examples: [{ sentence: 'Excuse me, is this seat taken?', translation: 'Com licença, este lugar está ocupado?' }] },
  { word: 'never mind', translations: ['deixa pra lá', 'não importa'], partOfSpeech: 'Expressão', ipa: '/ˌnevər ˈmaɪnd/', examples: [] },
  { word: 'by the way', translations: ['a propósito', 'aliás'], partOfSpeech: 'Expressão', ipa: '/baɪ ðə weɪ/', examples: [{ sentence: 'By the way, I found your keys.', translation: 'A propósito, encontrei suas chaves.' }] },
  { word: 'see you later', translations: ['até mais', 'vejo você depois'], partOfSpeech: 'Expressão', ipa: '/siː juː ˈleɪtər/', examples: [] },
  { word: 'good morning', translations: ['bom dia'], partOfSpeech: 'Expressão', ipa: '/ɡʊd ˈmɔːrnɪŋ/', examples: [] },
  { word: 'how are you', translations: ['como você está', 'tudo bem'], partOfSpeech: 'Expressão', ipa: '/haʊ ɑːr juː/', examples: [] },
  { word: 'how much is it', translations: ['quanto custa', 'qual é o preço'], partOfSpeech: 'Expressão', ipa: '/haʊ mʌtʃ ɪz ɪt/', examples: [] },
  { word: 'I do not know', translations: ['eu não sei', 'não sei'], partOfSpeech: 'Expressão', ipa: '/aɪ duː nɑːt noʊ/', examples: [] },
];

export const localDictionary = words;

export const normalizeDictionaryTerm = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('en-US')
  .replace(/[^a-z0-9\s']/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const aliasesFor = (entry: LocalDictionaryEntry) => [
  { value: normalizeDictionaryTerm(entry.word), direction: 'en-pt' as const },
  ...entry.translations.map((translation) => ({
    value: normalizeDictionaryTerm(translation),
    direction: 'pt-en' as const,
  })),
];

const levenshteinDistance = (left: string, right: string) => {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length];
};

export const searchLocalDictionary = (term: string): LocalDictionaryMatch[] => {
  const query = normalizeDictionaryTerm(term);
  if (query.length < 2 || query.length > 40) return [];

  const exactMatches = words.flatMap((entry) => {
    const alias = aliasesFor(entry).find((candidate) => candidate.value === query);
    return alias ? [{ entry, direction: alias.direction, distance: 0, matchType: 'exact' as const }] : [];
  });
  if (exactMatches.length) return exactMatches.slice(0, 6);

  const partialMatches = words.flatMap((entry) => {
    const alias = aliasesFor(entry).find((candidate) =>
      candidate.value.startsWith(query) || (query.length >= 4 && candidate.value.includes(query)),
    );
    return alias ? [{ entry, direction: alias.direction, distance: 0, matchType: 'partial' as const }] : [];
  });
  if (partialMatches.length) return partialMatches.slice(0, 6);
  if (query.length < 4) return [];

  const maxDistance = query.length <= 6 ? 1 : query.length <= 12 ? 2 : 3;
  return words
    .flatMap((entry) => {
      const nearest = aliasesFor(entry)
        .map((alias) => ({
          direction: alias.direction,
          distance: levenshteinDistance(query, alias.value),
        }))
        .sort((a, b) => a.distance - b.distance)[0];
      return nearest && nearest.distance > 0 && nearest.distance <= maxDistance
        ? [{ entry, ...nearest, matchType: 'fuzzy' as const }]
        : [];
    })
    .sort((a, b) => a.distance - b.distance || a.entry.word.localeCompare(b.entry.word))
    .slice(0, 5);
};

export const getLocalDictionaryEntry = (word: string) => {
  const normalized = normalizeDictionaryTerm(word);
  return words.find((entry) => normalizeDictionaryTerm(entry.word) === normalized);
};

export const getDailyDictionaryWord = (dateKey: string, preferredWords: string[] = []) => {
  const preferred = preferredWords
    .map(getLocalDictionaryEntry)
    .filter((entry): entry is LocalDictionaryEntry => Boolean(entry));
  const pool = preferred.length ? preferred : words;
  const dayNumber = Number(dateKey.replace(/\D/g, '')) || 1;
  return pool[dayNumber % pool.length];
};

export const getDailyDictionaryOptions = (answer: LocalDictionaryEntry) => {
  const answerIndex = words.findIndex((entry) => entry.word === answer.word);
  const distractors = [7, 19, 37]
    .map((offset) => words[(answerIndex + offset) % words.length])
    .filter((entry) => entry && entry.word !== answer.word);
  return [answer, ...distractors].map((entry) => entry.word);
};
