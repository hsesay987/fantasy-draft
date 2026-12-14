-- Pre-approval of community decks for tournament lineups.
ALTER TABLE "CustomGame" ADD COLUMN "preApprovedAt" TIMESTAMP(3);
