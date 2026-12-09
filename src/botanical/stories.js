import { plantCard, plants } from './plants.js';
import './stories.css';

const STORAGE_KEY = 'namsae.botanical.stories.v1';
const MAX_PHOTOS = 4;
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif']);
const jpegData = /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/;
const dateFormat = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
let storageNotice = '';
let justSavedId = null;

function readStories() {
  const records = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
  if (!Array.isArray(records) || !records.every(story =>
    story && typeof story.id === 'string' && /^[\w-]+$/.test(story.id) &&
    typeof story.title === 'string' && typeof story.body === 'string' &&
    Number.isFinite(Date.parse(story.createdAt)) && ['private', 'public'].includes(story.visibility) &&
    Array.isArray(story.images) && story.images.every(image => typeof image === 'string' && jpegData.test(image))
  )) throw new Error('invalid stories');
  return records;
}

export function loadStories() {
  try {
    const records = readStories();
    storageNotice = '';
    return records;
  } catch {
    storageNotice = '이 브라우저에 저장된 이야기를 읽을 수 없어요.';
    return [];
  }
}

function notice(ctx) {
  return storageNotice ? '<p class="story-notice" role="status">' + ctx.escape(storageNotice) + '</p>' : '';
}

function emptyCard(ctx, message, href, action) {
  return '<div class="story-empty">' + ctx.image('empty', '', 'story-sprig') +
    '<div><h2>' + ctx.escape(message) + '</h2><a href="' + href + '">' + action +
    '<span aria-hidden="true"> →</span></a></div></div>';
}

function storyCard(story, ctx) {
  const plant = plants.find(item => item.id === story.plant);
  const image = story.images[0];
  const name = story.visibility === 'private' ? '나만 보기' : '전체 공개';
  return '<article class="story-card"><a href="#/story/' + encodeURIComponent(story.id) + '">' +
    (image ? '<img class="story-cover" src="' + image + '" alt="" loading="lazy">' : '') +
    '<div><p class="story-meta">' + (plant ? ctx.escape(plant.name) + ' · ' : '') + name + '</p>' +
    '<h2>' + ctx.escape(story.title) + '</h2><p class="story-excerpt">' + ctx.escape(story.body) + '</p>' +
    '<time datetime="' + ctx.escape(story.createdAt) + '">' + dateFormat.format(new Date(story.createdAt)) +
    '</time></div></a></article>';
}

export function renderStories(root, ctx) {
  const plant = plants.find(item => item.id === ctx.params.get('plant'));
  const stories = ctx.stories.filter(story => story.visibility === 'public' && (!plant || story.plant === plant.id));
  const writeUrl = '#/write' + (plant ? '?plant=' + encodeURIComponent(plant.id) : '');
  root.innerHTML = '<section class="story-page"><header class="story-heading"><div><h1>함께 자라는 이야기</h1>' +
    '<p>작은 초록이 바꾸는 우리의 하루.</p></div><a class="story-button primary" href="' + writeUrl +
    '">' + ctx.icon('plus') + '글 작성</a></header>' + notice(ctx) +
    (plant ? '<div class="story-filter"><span>' + ctx.escape(plant.name) + ' 이야기</span><a href="#/stories">전체 보기</a></div>' : '') +
    (stories.length ? '<div class="story-list">' + stories.map(story => storyCard(story, ctx)).join('') + '</div>' :
      emptyCard(ctx, plant ? '이 식물의 첫 이야기를 남겨보세요' : '아직 등록된 이야기가 없어요', writeUrl, '이야기 쓰기')) +
    '</section>';
}

export function renderMy(root, ctx) {
  const showStories = ctx.params.get('tab') === 'stories';
  const stories = showStories ? ctx.stories : [];
  const myPlants = plants.filter(plant => ctx.saved.has(plant.id));
  const tab = (href, label, active) => '<a href="' + href + '"' + (active ? ' aria-current="page"' : '') + '>' + label + '</a>';
  root.innerHTML = '<section class="story-page"><header class="story-heading"><div><h1>마이</h1>' +
    '<p>저장한 식물과 내가 남긴 이야기.</p></div><a class="story-button" href="#/garden">내 정원 들어가기</a></header>' +
    '<nav class="story-tabs" aria-label="마이 보관함">' + tab('#/my', '저장한 식물', !showStories) +
    tab('#/my?tab=stories', '내 이야기', showStories) + '</nav>' +
    (showStories ? notice(ctx) + (stories.length ? '<div class="story-list">' + stories.map(story => storyCard(story, ctx)).join('') + '</div>' :
      emptyCard(ctx, '아직 작성한 이야기가 없어요', '#/write?from=my', '글 작성하기')) :
      myPlants.length ? '<div class="story-plant-list">' + myPlants.map(plant => plantCard(plant, ctx)).join('') + '</div>' :
      emptyCard(ctx, '저장한 항목이 없어요', '#/plants', '둘러보기')) +
    '</section>';
}

export function renderStory(root, ctx, id) {
  const story = ctx.stories.find(item => item.id === id);
  if (!story) {
    root.innerHTML = '<section class="story-page">' + notice(ctx) +
      emptyCard(ctx, '이 브라우저에서 이야기를 찾을 수 없어요', '#/stories', '이야기 목록') + '</section>';
    return;
  }
  const plant = plants.find(item => item.id === story.plant);
  const isPrivate = story.visibility === 'private';
  root.innerHTML = '<article class="story-reading"><a class="story-backlink" href="' +
    (isPrivate ? '#/my?tab=stories' : '#/stories') + '">' + ctx.icon('arrow-left') +
    (isPrivate ? '내 이야기' : '이야기') + '</a><header><p class="story-meta">' +
    (plant ? '<a href="#/plant/' + encodeURIComponent(plant.id) + '">' + ctx.escape(plant.name) + '</a> · ' : '') +
    (isPrivate ? '나만 보기' : '전체 공개') + '</p><h1>' + ctx.escape(story.title) + '</h1>' +
    '<time datetime="' + ctx.escape(story.createdAt) + '">' + dateFormat.format(new Date(story.createdAt)) +
    '</time></header>' + story.images.map((image, i) => '<img src="' + image + '" alt="' +
      ctx.escape(story.title) + '에 첨부한 사진 ' + (i + 1) + '">').join('') +
    '<p class="story-reading-body">' + ctx.escape(story.body) + '</p></article>';
  if (justSavedId === id) {
    justSavedId = null;
    ctx.toast('이야기를 저장했어요');
  }
}

async function importPhoto(file) {
  if (!PHOTO_TYPES.has(file.type)) throw new Error('JPG, PNG, WebP, AVIF 또는 HEIC 사진을 선택해 주세요.');
  if (file.size > 20 * 1024 * 1024) throw new Error('20MB 이하의 사진을 선택해 주세요.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error('이 사진을 열 수 없어요. JPG나 PNG로 저장한 뒤 다시 선택해 주세요.'); });
    const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const paint = canvas.getContext('2d');
    if (!paint) throw new Error('브라우저에서 사진을 읽을 수 없어요.');
    paint.fillStyle = '#faf7ed';
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.78);
    if (!jpegData.test(data)) throw new Error('사진을 저장할 수 있는 형식으로 변환하지 못했어요.');
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function persistStory(story) {
  const records = [story, ...readStories()];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  storageNotice = '';
  return records;
}

export function renderWrite(root, ctx) {
  const plant = plants.find(item => item.id === ctx.params.get('plant'));
  const returnPath = plant ? '/plant/' + plant.id : ctx.params.get('from') === 'my' ? '/my?tab=stories' : '/stories';
  const photos = [];
  root.innerHTML = '<section class="story-write"><header class="story-compose-bar"><a href="#' + returnPath +
    '" aria-label="뒤로 가기">' + ctx.icon('arrow-left') + '</a><b>글 작성</b><a href="#' + returnPath +
    '" aria-label="작성 닫기">' + ctx.icon('x') + '</a></header>' +
    '<form><div class="story-form-head"><div><span class="story-rule" aria-hidden="true"></span>' +
    '<h1>초록의 순간을<br>남겨보세요</h1></div>' + ctx.image('lavender', '', 'story-sprig') + '</div>' +
    (plant ? '<p class="story-plant-tag">' + ctx.escape(plant.name) + ' 이야기</p>' : '') +
    '<label for="story-title">제목</label><input id="story-title" name="title" maxlength="100" placeholder="나의 작은 초록" required>' +
    '<fieldset><legend>사진</legend><div class="story-photos"><div class="story-thumbnails"></div>' +
    '<button class="story-add-photo" type="button" aria-label="사진 추가">' + ctx.icon('plus') + '</button>' +
    '<input hidden type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"></div></fieldset>' +
    '<label for="story-body">내용</label><textarea id="story-body" name="body" rows="5" maxlength="8000" placeholder="어떤 이야기를 남기고 싶나요?" required></textarea>' +
    '<fieldset><legend>공개 범위</legend><div class="story-scope">' +
    [['private', '나만 보기'], ['public', '전체 공개']].map(([key, label], i) =>
      '<label><input type="radio" name="visibility" value="' + key + '"' + (!i ? ' checked' : '') + '><span>' +
      ctx.icon('check') + label + '</span></label>').join('') +
    '</div><p class="story-scope-note">글은 이 브라우저에 저장돼요. 전체 공개를 선택하면 이 기기의 이야기 목록에도 표시돼요.</p></fieldset>' +
    '<p class="story-form-error" role="alert"></p><footer class="story-compose-actions"><a class="story-button" href="#' +
    returnPath + '">취소</a><button class="story-button primary" type="submit">등록하기</button></footer></form></section>';

  const form = root.querySelector('form');
  const picker = form.querySelector('[type=file]');
  const add = form.querySelector('.story-add-photo');
  const submit = form.querySelector('[type=submit]');
  const thumbnails = form.querySelector('.story-thumbnails');
  const error = form.querySelector('.story-form-error');

  function refreshPhotos() {
    thumbnails.innerHTML = photos.map((photo, i) => '<div class="story-thumb"><img src="' + photo +
      '" alt="첨부 사진 ' + (i + 1) + '"><button type="button" data-remove="' + i + '" aria-label="사진 ' +
      (i + 1) + ' 삭제">' + ctx.icon('x') + '</button></div>').join('');
    add.hidden = photos.length >= MAX_PHOTOS;
  }
  add.addEventListener('click', () => picker.click());
  thumbnails.addEventListener('click', event => {
    const button = event.target.closest('button[data-remove]');
    if (!button) return;
    photos.splice(Number(button.dataset.remove), 1);
    refreshPhotos();
    (thumbnails.querySelector('button') ?? add).focus();
  });
  picker.addEventListener('change', async () => {
    const files = [...picker.files];
    picker.value = '';
    if (!files.length) return;
    if (files.length + photos.length > MAX_PHOTOS) {
      error.textContent = '사진은 한 이야기에 최대 ' + MAX_PHOTOS + '장까지 첨부할 수 있어요.';
      return;
    }
    add.disabled = submit.disabled = true;
    add.setAttribute('aria-busy', 'true');
    error.textContent = '';
    try {
      const decoded = [];
      for (const file of files) decoded.push(await importPhoto(file));
      photos.push(...decoded);
      refreshPhotos();
      (add.hidden ? thumbnails.querySelector('button:last-of-type') : add)?.focus();
    } catch (failure) {
      error.textContent = failure.message || '사진을 추가할 수 없어요.';
    } finally {
      add.disabled = submit.disabled = false;
      add.removeAttribute('aria-busy');
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const title = form.elements.title.value.trim();
    const body = form.elements.body.value.trim();
    if (!title || !body) {
      error.textContent = !title ? '제목을 입력해 주세요.' : '내용을 입력해 주세요.';
      form.elements[!title ? 'title' : 'body'].focus();
      return;
    }
    submit.disabled = true;
    const story = {
      id: Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join(''),
      title, body, images: [...photos], plant: plant?.id ?? null,
      createdAt: new Date().toISOString(), visibility: form.elements.visibility.value,
    };
    try {
      const records = navigator.locks ? await navigator.locks.request(STORAGE_KEY, () => persistStory(story)) : persistStory(story);
      ctx.stories = records;
      if (root.contains(form)) {
        justSavedId = story.id;
        ctx.go('/story/' + story.id);
      }
    } catch (failure) {
      error.textContent = failure.name === 'QuotaExceededError' ?
        '브라우저 저장 공간이 부족해요. 첨부한 사진 수를 줄인 뒤 다시 등록해 주세요.' :
        '이야기를 저장할 수 없어요. 브라우저 저장소를 확인한 뒤 다시 등록해 주세요.';
    } finally {
      submit.disabled = false;
    }
  });
}
