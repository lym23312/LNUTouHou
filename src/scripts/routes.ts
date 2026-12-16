import { home } from './pages/home';
import { view } from './pages/view';
import { about } from './pages/about';
import { works } from './pages/works';
import { service } from './pages/service';
import { gallery } from './pages/gallery';
import { book } from './pages/book';
import { contact } from './pages/contact';

export interface Route {
  enter: () => void;
  leave: () => void;
}

const still: Route = { enter: () => {}, leave: () => {} };

export const routes: Record<string, Route> = {
  index: home,
  view,
  about,
  works,
  service,
  gallery,
  book,
  contact,
  game: still,
  press: still,
  404: still,
};
