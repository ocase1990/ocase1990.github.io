// English and Brazilian Portuguese. Elements opt in with data-t="key",
// or data-t-label / data-t-content for an aria-label or content attribute.
const TEXT = {
  en: {
    'page.title': 'Casey Giordano',
    'page.description': "Hello. I'm Casey Giordano. I build things.",
    'home.hello': "Hello. I'm Casey Giordano.",
    'home.build': 'I build things.',
    red: 'Red',
    yellow: 'Yellow',
    you: 'you',
    friend: 'friend',
    invite: 'Invite a friend',
    join: 'Join the game',
    decline: 'Not now',
    link: 'Invite link',
    copy: 'Copy link',
    copied: 'Copied',
    keepOpen: 'Keep this page open while your friend joins.',
    leave: 'Leave game',
    privacy: "Online games connect your two browsers directly, so your friend's browser can see your IP address.",
    'net.making': 'Making your invite link…',
    'net.connecting': 'Connecting to your friend…',
    'net.send': 'Send the link to your friend. The game starts when they join.',
    'net.dropped': 'Your friend disconnected. They can rejoin with the same link.',
    'net.lost': 'Lost the connection. Trying to rejoin…',
    'net.absent': "Your friend's page isn't open right now. Still trying…",
    'net.left': 'Your friend left the game.',
    'net.full': 'That game already has two players. You can start your own.',
    'net.problem': "Can't reach the game service. Check your connection and try again.",
    'c4.title': 'Play Connect Four',
    'c4.intro': 'Send a friend a link and play them live, or share one screen. First to line up four wins.',
    'c4.local': 'Play on this screen',
    'c4.again': 'Play again',
    'c4.board': 'Connect Four board',
    'c4.column': 'Column {n}, from the bottom: {discs}',
    'c4.columnEmpty': 'Column {n}, empty',
    'c4.pick': 'Pick how you want to play.',
    'c4.invited': 'A friend invited you to a game.',
    'c4.draw': "The board is full. It's a draw.",
    'c4.wins': '{color} wins!',
    'c4.youWin': 'You win!',
    'c4.friendWins': 'Your friend wins this one.',
    'c4.turn': "{color}'s turn.",
    'c4.yourTurn.red': "Your turn. You're red.",
    'c4.yourTurn.yellow': "Your turn. You're yellow.",
    'c4.friendTurn': "Your friend's turn.",
    'c4.waitAgain': 'Waiting for your friend to play again.',
    'c4.wantsAgain': 'Your friend wants to play again.',
    'te.name': 'Tethered',
    'te.pageTitle': 'Tethered, a climbing game for two',
    'te.pitch': 'Two climbers, one rope, and a rising tide. Climb together or go down together.',
    'te.play': 'Play Tethered',
    'te.scene': 'A yellow climber holding on to a ledge while a red climber swings below on the rope.',
    'te.home': 'Casey Giordano',
    'te.local': 'Share this keyboard',
    'te.again': 'Climb again',
    'te.pick': 'You need two people for this one.',
    'te.invited': 'Someone wants to climb with you.',
    'te.you.red': "You're the red climber.",
    'te.you.yellow': "You're the yellow climber.",
    'te.both': 'Red uses W A S D. Yellow uses the arrow keys.',
    'te.waiting': 'Paused. Waiting for your partner…',
    'te.height': '{n} m',
    'te.best': 'Best {n} m',
    'te.sunk.red': 'The tide got Red.',
    'te.sunk.yellow': 'The tide got Yellow.',
    'te.result': 'You climbed {n} m together.',
    'te.record': 'New best: {n} m together!',
    'te.how': 'How to climb',
    'te.how.move': 'Move with A and D, or the left and right arrows.',
    'te.how.jump': 'Jump with W, the up arrow or Space.',
    'te.how.hold': 'Hold on with S, the down arrow or Shift. You become an anchor, so your partner can’t pull you off.',
    'te.how.boost': 'Jump from right beside a partner who is holding on to go much higher.',
    'te.how.reel': 'Dangling? Keep jump pressed to climb the rope while your partner holds on.',
    'te.how.heart': 'Press E to send a heart.',
    'te.hint.start': 'Climb! The tide is coming.',
    'te.hint.high': 'Too high? One holds on. The other jumps from right beside them. Then hold on up there, and pull your partner up.',
    'te.hint.peg': 'Boost up and hold on to the peg. Your partner climbs the rope and flips past you.',
    'te.left': 'Left',
    'te.right': 'Right',
    'te.jump': 'Jump',
    'te.hold': 'Hold',
    'te.heart': 'Send a heart',
    'te.soundOn': 'Sound: on',
    'te.soundOff': 'Sound: off',
    'te.canvas': 'The climb: two climbers joined by a rope on a tower of ledges',
  },
  pt: {
    'page.title': 'Casey Giordano',
    'page.description': 'Olá. Eu sou Casey Giordano. Eu crio coisas.',
    'home.hello': 'Olá. Eu sou Casey Giordano.',
    'home.build': 'Eu crio coisas.',
    red: 'Vermelho',
    yellow: 'Amarelo',
    you: 'você',
    friend: 'a outra pessoa',
    invite: 'Convidar alguém',
    join: 'Entrar no jogo',
    decline: 'Agora não',
    link: 'Link do convite',
    copy: 'Copiar link',
    copied: 'Copiado',
    keepOpen: 'Deixe esta página aberta enquanto a outra pessoa entra.',
    leave: 'Sair do jogo',
    privacy: 'Nas partidas online, os dois navegadores se conectam diretamente. Por isso, o navegador da outra pessoa consegue ver o seu endereço IP.',
    'net.making': 'Criando o link do convite…',
    'net.connecting': 'Conectando com a outra pessoa…',
    'net.send': 'Envie o link. O jogo começa quando a outra pessoa entrar.',
    'net.dropped': 'A outra pessoa perdeu a conexão. Ela pode voltar pelo mesmo link.',
    'net.lost': 'A conexão caiu. Tentando voltar…',
    'net.absent': 'A página da outra pessoa não está aberta agora. Ainda tentando…',
    'net.left': 'A outra pessoa saiu do jogo.',
    'net.full': 'Esse jogo já tem duas pessoas. Você pode começar outro.',
    'net.problem': 'Não foi possível acessar o serviço do jogo. Verifique sua conexão e tente de novo.',
    'c4.title': 'Jogue Lig 4',
    'c4.intro': 'Mande um link e jogue ao vivo com alguém, ou dividam a mesma tela. Quem alinhar quatro peças primeiro vence.',
    'c4.local': 'Jogar nesta tela',
    'c4.again': 'Jogar de novo',
    'c4.board': 'Tabuleiro de Lig 4',
    'c4.column': 'Coluna {n}, de baixo para cima: {discs}',
    'c4.columnEmpty': 'Coluna {n}, vazia',
    'c4.pick': 'Escolha como você quer jogar.',
    'c4.invited': 'Você recebeu um convite para jogar.',
    'c4.draw': 'O tabuleiro encheu. Deu empate.',
    'c4.wins': '{color} venceu!',
    'c4.youWin': 'Você venceu!',
    'c4.friendWins': 'A outra pessoa venceu esta.',
    'c4.turn': 'Vez do {color}.',
    'c4.yourTurn.red': 'Sua vez. Você joga com as peças vermelhas.',
    'c4.yourTurn.yellow': 'Sua vez. Você joga com as peças amarelas.',
    'c4.friendTurn': 'Vez da outra pessoa.',
    'c4.waitAgain': 'Esperando a outra pessoa querer jogar de novo.',
    'c4.wantsAgain': 'A outra pessoa quer jogar de novo.',
    'te.name': 'Por um Fio',
    'te.pageTitle': 'Por um Fio, um jogo de escalada para dois',
    'te.pitch': 'Uma dupla, uma corda e a maré subindo. Ou vocês sobem juntos, ou caem juntos.',
    'te.play': 'Jogar Por um Fio',
    'te.scene': 'Um bonequinho amarelo se segura na beirada enquanto o vermelho balança na corda, logo abaixo.',
    'te.home': 'Casey Giordano',
    'te.local': 'Dividir este teclado',
    'te.again': 'Escalar de novo',
    'te.pick': 'Este jogo é para duas pessoas.',
    'te.invited': 'Alguém quer escalar com você.',
    'te.you.red': 'Você é o bonequinho vermelho.',
    'te.you.yellow': 'Você é o bonequinho amarelo.',
    'te.both': 'O vermelho usa W A S D. O amarelo usa as setas.',
    'te.waiting': 'Pausado. Esperando sua dupla…',
    'te.height': '{n} m',
    'te.best': 'Recorde {n} m',
    'te.sunk.red': 'A maré pegou o vermelho.',
    'te.sunk.yellow': 'A maré pegou o amarelo.',
    'te.result': 'Vocês subiram {n} m juntos.',
    'te.record': 'Novo recorde: {n} m juntos!',
    'te.how': 'Como escalar',
    'te.how.move': 'Ande com A e D ou com as setas para os lados.',
    'te.how.jump': 'Pule com W, seta para cima ou Espaço.',
    'te.how.hold': 'Segure firme com S, seta para baixo ou Shift. Você vira uma âncora, e sua dupla não consegue te puxar.',
    'te.how.boost': 'Pule bem ao lado da sua dupla enquanto ela segura firme para ir muito mais alto.',
    'te.how.reel': 'Ficou no ar? Mantenha o pulo apertado para subir pela corda enquanto sua dupla segura firme.',
    'te.how.heart': 'Aperte E para mandar um coração.',
    'te.hint.start': 'Subam! A maré está vindo.',
    'te.hint.high': 'Alto demais? Uma pessoa segura firme e a outra pula bem ao lado dela. Lá em cima, segure firme e puxe sua dupla.',
    'te.hint.peg': 'Pegue impulso e segure no pino. Sua dupla sobe pela corda e salta por cima de você.',
    'te.left': 'Esquerda',
    'te.right': 'Direita',
    'te.jump': 'Pular',
    'te.hold': 'Segurar',
    'te.heart': 'Mandar um coração',
    'te.soundOn': 'Som: ligado',
    'te.soundOff': 'Som: desligado',
    'te.canvas': 'A escalada: dois bonequinhos ligados por uma corda em uma torre de plataformas',
  },
};

// Storage can be blocked in private windows, so never rely on it.
export const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* fine */ } },
};

const saved = store.get('language');
let language = saved in TEXT ? saved : navigator.language?.toLowerCase().startsWith('pt') ? 'pt' : 'en';
const listeners = [];

export function t(key, values = {}) {
  const text = TEXT[language][key] ?? TEXT.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);
}

/** Runs now and again whenever the language changes. */
export function onLanguage(listener) {
  listeners.push(listener);
  listener();
}

function apply() {
  document.documentElement.lang = language === 'pt' ? 'pt-BR' : 'en';
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
  for (const el of document.querySelectorAll('[data-t-content]')) el.setAttribute('content', t(el.dataset.tContent));
  const button = document.getElementById('language');
  if (button) {
    // Named in the language it switches to, so the right reader can find it.
    button.textContent = language === 'pt' ? 'English' : 'Português';
    button.lang = language === 'pt' ? 'en' : 'pt-BR';
  }
}

document.getElementById('language')?.addEventListener('click', () => {
  language = language === 'pt' ? 'en' : 'pt';
  store.set('language', language);
  apply();
  listeners.forEach((listener) => listener());
});
apply();
