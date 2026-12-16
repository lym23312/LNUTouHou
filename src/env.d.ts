declare namespace App {
  interface Locals {
    editing: boolean;
    exhibition: import('./data/collection').Artwork[];
    collection: import('./data/collection').Artwork[];
    edits: import('./data/edits').Edits;
    editPath: string;
    menuFields: import('./data/edits').Edits['fields'];
  }
}
