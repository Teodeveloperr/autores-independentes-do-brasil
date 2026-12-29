-- Autor cadastrado por uma editora (plano Editora): perfil sem login, ligado à conta da editora.
ALTER TABLE "Author" ADD COLUMN "editoraId" TEXT;
CREATE INDEX "Author_editoraId_idx" ON "Author"("editoraId");
ALTER TABLE "Author" ADD CONSTRAINT "Author_editoraId_fkey" FOREIGN KEY ("editoraId") REFERENCES "Author"("id") ON DELETE CASCADE ON UPDATE CASCADE;
