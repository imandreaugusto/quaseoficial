import logoUrl from '../assets/images/brazilian-official-logo.jpg';
import harvardPhotoUrl from '../assets/images/harvard-widener-unsplash.jpg';

interface RankingArtworkDetails {
  name: string;
  rank: number;
  points: number;
  weekStart: string;
}

function loadImage(source: string, description: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Não foi possível carregar ${description}.`));
    image.src = source;
  });
}

function drawCover(context: CanvasRenderingContext2D, image: HTMLImageElement, width: number, height: number) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  context.drawImage(image, (image.naturalWidth - sourceWidth) / 2, 0, sourceWidth, sourceHeight, 0, 0, width, height);
}

export async function createRankingArtwork({ name, rank, points, weekStart }: RankingArtworkDetails): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível preparar a imagem neste navegador.');

  const [logo, harvard] = await Promise.all([
    loadImage(logoUrl, 'a logo oficial'),
    loadImage(harvardPhotoUrl, 'a fotografia da universidade')
  ]);
  if (document.fonts) {
    const fonts = await Promise.allSettled([
      document.fonts.load('700 90px "Playfair Display"'),
      document.fonts.load('600 36px Poppins')
    ]);
    if (fonts.some((font) => font.status === 'rejected')) {
      console.warn('Brazilian Games: fontes externas indisponíveis; usando fontes locais.');
    }
  }

  context.fillStyle = '#09132d';
  context.fillRect(0, 0, 1080, 1920);
  drawCover(context, harvard, 1080, 1400);
  const overlay = context.createLinearGradient(0, 0, 0, 1600);
  overlay.addColorStop(0, 'rgba(5, 12, 31, 0.72)');
  overlay.addColorStop(0.35, 'rgba(7, 16, 39, 0.40)');
  overlay.addColorStop(0.72, 'rgba(7, 15, 35, 0.91)');
  overlay.addColorStop(1, '#09132d');
  context.fillStyle = overlay;
  context.fillRect(0, 0, 1080, 1600);

  context.strokeStyle = 'rgba(247, 225, 180, 0.38)';
  context.lineWidth = 2;
  context.strokeRect(54, 100, 972, 1720);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = 'rgba(0, 0, 0, 0.75)';
  context.shadowBlur = 18;

  const sourceWidth = logo.naturalWidth * 0.9;
  const sourceHeight = logo.naturalHeight * 0.30;
  const logoWidth = 600;
  context.drawImage(logo, logo.naturalWidth * 0.06, logo.naturalHeight * 0.36, sourceWidth, sourceHeight,
    240, 145, logoWidth, logoWidth * sourceHeight / sourceWidth);

  context.fillStyle = '#eadab9';
  context.font = '600 27px Poppins, sans-serif';
  context.fillText('BRAZILIAN GAMES · DESTAQUE DA SEMANA', 540, 390, 870);
  context.fillStyle = '#fffaf0';
  context.font = '700 88px "Playfair Display", Georgia, serif';
  context.fillText('Seu inglês', 540, 505, 900);
  context.fillStyle = '#f5d399';
  context.fillText('em destaque.', 540, 610, 900);

  context.fillStyle = '#fffaf0';
  context.font = '700 200px "Playfair Display", Georgia, serif';
  context.fillText(`${rank}º`, 540, 810);
  context.fillStyle = '#f5d399';
  context.font = '700 38px Poppins, sans-serif';
  context.fillText('LUGAR NO RANKING', 540, 940);

  let nameSize = 68;
  do {
    context.font = `700 ${nameSize}px Poppins, sans-serif`;
    if (context.measureText(name).width <= 850 || nameSize <= 34) break;
    nameSize -= 2;
  } while (nameSize >= 34);
  context.fillStyle = '#fffaf0';
  context.fillText(name, 540, 1050, 850);
  context.fillStyle = '#f5f2eb';
  context.font = '500 37px Poppins, sans-serif';
  context.fillText('Sua dedicação ao inglês', 540, 1150, 870);
  context.fillText('merece ser celebrada.', 540, 1205, 870);
  context.fillStyle = '#e5d4b8';
  context.font = '500 32px Poppins, sans-serif';
  context.fillText('Aprendendo e evoluindo com', 540, 1305, 870);
  context.fillStyle = '#fffaf0';
  context.font = '700 39px Poppins, sans-serif';
  context.fillText('BRAZILIAN IN ACTION', 540, 1365, 870);
  context.fillStyle = '#f5d399';
  context.font = '700 34px Poppins, sans-serif';
  context.fillText(`${points} PONTOS`, 540, 1450);
  context.fillStyle = '#d7dcea';
  context.font = '500 23px Poppins, sans-serif';
  context.fillText(`POSIÇÃO ATUAL · SEMANA DE ${weekStart.split('-').reverse().join('/')}`, 540, 1505, 900);
  context.fillStyle = '#f6f7fc';
  context.font = '600 30px Poppins, sans-serif';
  context.fillText('brazilianinaction.com', 540, 1580);
  context.fillStyle = '#e3d8c6';
  context.font = '600 25px Poppins, sans-serif';
  context.fillText('INSTAGRAM · TIKTOK · YOUTUBE', 540, 1640, 900);
  context.fillStyle = '#f5d399';
  context.font = '700 34px Poppins, sans-serif';
  context.fillText('@brazilianinaction', 540, 1695);
  context.shadowBlur = 0;
  context.fillStyle = '#b4bdce';
  context.font = '400 20px Poppins, sans-serif';
  context.fillText('Imagem ilustrativa: Biblioteca Widener, Harvard', 540, 1750, 900);
  context.fillText('Foto: Pascal Bernardon / Unsplash · Sem afiliação com Harvard', 540, 1785, 900);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Não foi possível gerar a imagem da conquista.'));
    }, 'image/png');
  });
  return new File([blob], 'minha-conquista-brazilian-games.png', { type: 'image/png' });
}
