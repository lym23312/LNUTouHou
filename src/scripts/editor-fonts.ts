import { fonts, fieldStyle, localFace, localFontId, webFamily, type LocalFont, type TextEdit } from '../data/edits';

const groups = {
  zh: '中文',
  ja: '日文',
  both: '中日通用',
  extended: '扩展汉字与专用字库',
};

const weights: Record<number, string> = {
  100: 'Thin', 200: 'ExtraLight', 290: 'Light', 300: 'Light', 350: 'DemiLight',
  400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Heavy',
};
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s_-]/g, '');

export function setupFontPicker(toolbar: HTMLElement, choose: (id: TextEdit['font']) => void) {
  const button = toolbar.querySelector<HTMLButtonElement>('#edit-font-button')!;
  const label = button.querySelector('span')!;
  const panel = toolbar.querySelector<HTMLElement>('#edit-font-panel')!;
  const filter = panel.querySelector<HTMLInputElement>('#edit-font-query')!;
  const reload = panel.querySelector<HTMLButtonElement>('#edit-font-refresh')!;
  const list = panel.querySelector<HTMLSelectElement>('#edit-font')!;
  const status = panel.querySelector<HTMLElement>('#edit-font-status')!;
  let faces: LocalFont[] = [];
  let selected = '';
  let notice = '';

  function render() {
    const terms = filter.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    const fragment = document.createDocumentFragment();
    function addGroup(title: string, options: HTMLOptionElement[]) {
      const matches = options.filter(option => {
        const index = normalize([option.text, option.title, title].join(' '));
        return terms.every(term => index.includes(term));
      });
      if (!matches.length) return;
      const group = document.createElement('optgroup');
      group.label = title;
      group.append(...matches);
      fragment.append(group);
    }
    const presets = Object.entries(fonts).map(([id, [name, family]]) => {
      const option = new Option(name, id);
      option.style.fontFamily = family;
      return option;
    });
    addGroup('常用', [new Option('默认字体', ''), ...presets]);
    for (const [key, title] of Object.entries(groups)) {
      const options = faces.filter(face => face.group === key).map(face => {
        const weight = weights[face.weight] ?? '';
        const name = face.weight === 400 ? face.label : `${face.label} · ${weight} ${face.weight}`;
        const font = localFontId(face);
        const option = new Option(name, font);
        const availability = webFamily(face) ? '可打包' : '本机字体';
        option.title = [availability, ...face.aliases, weight, String(face.weight)].join(' / ');
        option.style.cssText = fieldStyle({font})!;
        return option;
      });
      addGroup('本机 · ' + title, options);
    }
    list.replaceChildren(fragment);
    list.value = selected;
    status.textContent = notice || (list.options.length ? '' : '没有匹配的字体');
    status.hidden = !status.textContent;
    list.hidden = !list.options.length;
    if (terms.length) {
      list.scrollTop = 0;
    } else {
      const saved = localFace(selected);
      const name = list.selectedOptions[0]?.text ?? (saved ? saved.family + ' · ' + saved.weight : '默认字体');
      label.textContent = name;
      button.title = name;
    }
  }

  function place() {
    const rect = button.getBoundingClientRect();
    const x = Math.max(10, Math.min(innerWidth - panel.offsetWidth - 10, rect.left));
    panel.style.left = x + 'px';
    panel.style.bottom = innerHeight - toolbar.getBoundingClientRect().top + 8 + 'px';
  }

  async function refresh(manual: boolean) {
    reload.disabled = true;
    notice = '正在读取本机字体…';
    render();
    try {
      const response = await fetch('/__edit/fonts', {
        method: 'POST', headers: {'X-Refresh-Fonts': manual ? '1' : '0'},
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      faces = data.sort((a: LocalFont,b: LocalFont) => a.label.localeCompare(b.label,'zh-CN') || a.weight-b.weight);
      notice = '';
    } catch (error) {
      notice = error instanceof Error ? error.message : '无法读取本机字体';
    } finally {
      reload.disabled = false;
      render();
    }
  }

  function select(id: TextEdit['font']) {
    selected = id ?? '';
    filter.value = '';
    render();
  }
  function apply() {
    if (list.selectedIndex < 0) return;
    const id = (list.value || undefined) as TextEdit['font'];
    select(id);
    choose(id);
    panel.hidePopover();
    button.focus({preventScroll:true});
  }
  panel.addEventListener('toggle', () => {
    if (!panel.matches(':popover-open')) return;
    filter.value = '';
    render();
    place();
    filter.focus({preventScroll:true});
    list.selectedOptions[0]?.scrollIntoView({block:'nearest'});
  });
  window.addEventListener('resize', () => {
    if (panel.matches(':popover-open')) place();
  });
  filter.addEventListener('input',render);
  filter.addEventListener('keydown',event => {
    if (event.isComposing || !list.options.length) return;
    if (event.key === 'ArrowDown' || event.key === 'Enter') {
      event.preventDefault();
      if (list.selectedIndex < 0) list.selectedIndex = 0;
      if (event.key === 'Enter') apply();
      else list.focus();
    }
  });
  let navigating = false;
  list.addEventListener('change', () => { if (!navigating) apply(); });
  list.addEventListener('pointerdown', () => { navigating = false; });
  list.addEventListener('keydown',event => {
    navigating = true;
    if (event.key === 'Enter' || event.key === ' ') {event.preventDefault();apply();}
  });
  list.addEventListener('blur', () => { navigating = false; });
  reload.addEventListener('click',()=>void refresh(true));
  void refresh(false);
  return select;
}
