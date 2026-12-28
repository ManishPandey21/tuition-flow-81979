import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Trash2, Edit, Image as ImageIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface Question {
  id: string;
  question_text: string;
  question_type: string;
  subject: string;
  topic?: string;
  marks: number;
  difficulty_level?: string | null;
  options?: any;
  correct_answer?: string;
  board?: string;
  grade?: string;
  image_url?: string;
}

interface QuestionListProps {
  questions: Question[];
  isLoading: boolean;
  onDelete: (id: string) => void;
  onEdit?: (question: Question) => void;
}

const QuestionList = ({ questions, isLoading, onDelete, onEdit }: QuestionListProps) => {
  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-4 w-3/4" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3 mt-2" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          No questions found. Create your first question to get started.
        </CardContent>
      </Card>
    );
  }

  const getTypeLabel = (type: string) => {
    switch (type) {
      case "mcq":
        return "Multiple Choice";
      case "descriptive":
        return "Descriptive";
      case "true_false":
        return "True/False";
      default:
        return type;
    }
  };

  const getDifficultyColor = (level: string) => {
    switch (level) {
      case "easy":
        return "bg-green-700";
      case "medium":
        return "bg-yellow-700";
      case "hard":
        return "bg-red-700";
      default:
        return "bg-gray-500";
    }
  };

  return (
    <div className="space-y-4">
      {questions.map((question) => (
        <Card key={question.id}>
          <CardHeader>
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <p className="font-medium mb-2 whitespace-pre-wrap">{question.question_text}</p>
                {question.image_url && (
                  <img 
                    src={question.image_url} 
                    alt="Question diagram" 
                    className="max-h-48 my-2 rounded-lg border border-border"
                  />
                )}
                <div className="flex gap-2 flex-wrap">
                  {question.board && (
                    <Badge variant="secondary">{question.board}</Badge>
                  )}
                  {question.grade && (
                    <Badge variant="secondary">Class {question.grade}</Badge>
                  )}
                  <Badge variant="outline">{question.subject}</Badge>
                  {question.topic && (
                    <Badge variant="outline">{question.topic}</Badge>
                  )}
                  <Badge variant="outline">{getTypeLabel(question.question_type)}</Badge>
                  {question.difficulty_level && (
                    <Badge className={getDifficultyColor(question.difficulty_level)}>
                      {question.difficulty_level}
                    </Badge>
                  )}
                  <Badge variant="outline">{question.marks} marks</Badge>
                  {question.image_url && (
                    <Badge variant="outline" className="gap-1">
                      <ImageIcon className="h-3 w-3" />
                      Has Image
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                {onEdit && (
                  <Button aria-label="Edit question"
                    variant="ghost"
                    size="sm"
                    onClick={() => onEdit(question)}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                )}
                <Button aria-label="Delete question"
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(question.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          {question.question_type === "mcq" && question.options && (
            <CardContent>
              <div className="space-y-1">
                {question.options.map((option: any, index: number) => (
                  <div
                    key={index}
                    className={`text-sm p-2 rounded ${
                      option.is_correct ? "bg-green-50 font-medium" : ""
                    }`}
                  >
                    {String.fromCharCode(65 + index)}. {option.text}
                    {option.is_correct && (
                      <span className="ml-2 text-green-700">(Correct)</span>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  );
};

export default QuestionList;