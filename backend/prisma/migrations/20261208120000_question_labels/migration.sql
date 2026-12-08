-- Admin classification of trivia questions: a level and admin-made labels.
ALTER TABLE "TriviaCategory" ADD COLUMN "level" INTEGER;
ALTER TABLE "TriviaCategory" ADD COLUMN "labels" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "TriviaSurvey" ADD COLUMN "level" INTEGER;
ALTER TABLE "TriviaSurvey" ADD COLUMN "labels" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "QuestionLabel" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuestionLabel_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "QuestionLabel_name_key" ON "QuestionLabel"("name");
