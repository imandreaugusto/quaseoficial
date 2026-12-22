const unsavedBoards = new Set<symbol>();

export const setBoardHasUnsavedChanges = (boardId: symbol, hasChanges: boolean) => {
  if (hasChanges) unsavedBoards.add(boardId);
  else unsavedBoards.delete(boardId);
};

export const confirmDiscardBoardChanges = () => (
  unsavedBoards.size === 0
  || window.confirm('Há alterações na lousa que ainda não foram baixadas. Deseja sair mesmo assim? O conteúdo será perdido.')
);
