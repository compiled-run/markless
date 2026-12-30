// Comments around the page's nodes when an author's element (a document's <body>) is the container.
export const PROTOCOL_CONTAINER_START_COMMENT = 'markless:page-start';
export const PROTOCOL_CONTAINER_END_COMMENT = 'markless:page-end';
export const PROTOCOL_CONTAINER_HOST_NODE_ID = 'container';
// An @if, @switch or @try start comment: it, its content and the comment `/` + its text are one step of an element address.
export const PROTOCOL_BLOCK_START_COMMENT = /^markless:(?:branch|arm-branch|async):/;
// A keyed row that is not one element renders between this comment and `/` + its text.
export const PROTOCOL_ROW_COMMENT = 'markless:row';
// Stands right before the rows of a list inside a row when no count of the elements around them holds.
export const PROTOCOL_ROWS_START_COMMENT = 'markless:rows';
// Comments a page-level census skips: arm-branch anchors (their boundary indexes them), rows, text marks.
export const PROTOCOL_UNCOUNTED_COMMENT = /^$|^t:|^\/?markless:(?:arm-branch:|rows?$)/;
