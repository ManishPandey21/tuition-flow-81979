import { useState, useEffect } from "react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import type { EmailRecipient } from "./EmailComposer";

interface RecipientSelectorProps {
  type: 'parents' | 'students';
  onRecipientsChange: (recipients: EmailRecipient[], filter: any) => void;
}

export const RecipientSelector = ({ type, onRecipientsChange }: RecipientSelectorProps) => {
  const [selectionType, setSelectionType] = useState<'single' | 'class' | 'grade' | 'board' | 'all'>('single');
  const [selectedId, setSelectedId] = useState<string>("");
  const [selectedGrade, setSelectedGrade] = useState<string>("");
  const [selectedBoard, setSelectedBoard] = useState<string>("");
  const [showRecipientList, setShowRecipientList] = useState(false);
  const [recipients, setRecipients] = useState<EmailRecipient[]>([]);

  // Fetch classes
  const { data: classes } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("id, name, grade")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  // Fetch recipients based on selection
  useEffect(() => {
    const fetchRecipients = async () => {
      let query;
      let filter: any = { type: selectionType };

      if (type === 'parents') {
        query = supabase
          .from("parents")
          .select(`
            id,
            full_name,
            email,
            student_id,
            students!inner(id, class_id, grade, board)
          `);

        if (selectionType === 'single' && selectedId) {
          query = query.eq('id', selectedId);
          filter.parentId = selectedId;
        } else if (selectionType === 'class' && selectedId) {
          query = query.eq('students.class_id', selectedId);
          filter.classId = selectedId;
        } else if (selectionType === 'grade' && selectedGrade) {
          query = query.eq('students.grade', selectedGrade);
          filter.grade = selectedGrade;
        } else if (selectionType === 'board' && selectedBoard) {
          query = query.eq('students.board', selectedBoard);
          filter.board = selectedBoard;
        }
      } else {
        query = supabase
          .from("students")
          .select(`
            id,
            full_name,
            email,
            class_id,
            grade,
            board
          `);

        if (selectionType === 'single' && selectedId) {
          query = query.eq('id', selectedId);
          filter.studentId = selectedId;
        } else if (selectionType === 'class' && selectedId) {
          query = query.eq('class_id', selectedId);
          filter.classId = selectedId;
        } else if (selectionType === 'grade' && selectedGrade) {
          query = query.eq('grade', selectedGrade);
          filter.grade = selectedGrade;
        } else if (selectionType === 'board' && selectedBoard) {
          query = query.eq('board', selectedBoard);
          filter.board = selectedBoard;
        }
      }

      const { data, error } = await query;
      if (error) {
        console.error("Error fetching recipients:", error);
        return;
      }

      const mappedRecipients: EmailRecipient[] = data
        ?.filter(item => item.email)
        .map(item => ({
          email: item.email,
          name: item.full_name,
          type: type === 'parents' ? 'parent' as const : 'student' as const,
        })) || [];

      setRecipients(mappedRecipients);
      onRecipientsChange(mappedRecipients, filter);
    };

    if (
      selectionType === 'all' ||
      (selectionType === 'single' && selectedId) ||
      (selectionType === 'class' && selectedId) ||
      (selectionType === 'grade' && selectedGrade) ||
      (selectionType === 'board' && selectedBoard)
    ) {
      fetchRecipients();
    }
  }, [selectionType, selectedId, selectedGrade, selectedBoard, type, onRecipientsChange]);

  // Fetch list for single selection
  const { data: singleList } = useQuery({
    queryKey: [type, 'list'],
    queryFn: async () => {
      if (type === 'parents') {
        const { data, error } = await supabase
          .from("parents")
          .select("id, full_name, email")
          .order("full_name");
        if (error) throw error;
        return data;
      } else {
        const { data, error } = await supabase
          .from("students")
          .select("id, full_name, email")
          .order("full_name");
        if (error) throw error;
        return data;
      }
    },
    enabled: selectionType === 'single',
  });

  return (
    <Card className="p-6 space-y-6">
      <div>
        <Label className="text-base font-semibold mb-4 block">Select Recipients</Label>
        <RadioGroup value={selectionType} onValueChange={(v: any) => {
          setSelectionType(v);
          setSelectedId("");
          setSelectedGrade("");
          setSelectedBoard("");
        }}>
          <div className="space-y-4">
            <div className="flex items-start space-x-3">
              <RadioGroupItem value="single" id="single" />
              <div className="flex-1">
                <Label htmlFor="single" className="font-medium">Single {type === 'parents' ? 'Parent' : 'Student'}</Label>
                {selectionType === 'single' && (
                  <Select value={selectedId} onValueChange={setSelectedId}>
                    <SelectTrigger className="mt-2">
                      <SelectValue placeholder={`Select ${type === 'parents' ? 'parent' : 'student'}`} />
                    </SelectTrigger>
                    <SelectContent>
                      {singleList?.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.full_name} ({item.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <RadioGroupItem value="class" id="class" />
              <div className="flex-1">
                <Label htmlFor="class" className="font-medium">All {type === 'parents' ? 'Parents' : 'Students'} from a Class</Label>
                {selectionType === 'class' && (
                  <Select value={selectedId} onValueChange={setSelectedId}>
                    <SelectTrigger className="mt-2">
                      <SelectValue placeholder="Select class" />
                    </SelectTrigger>
                    <SelectContent>
                      {classes?.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {cls.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <RadioGroupItem value="grade" id="grade" />
              <div className="flex-1">
                <Label htmlFor="grade" className="font-medium">All {type === 'parents' ? 'Parents' : 'Students'} from a Grade</Label>
                {selectionType === 'grade' && (
                  <Select value={selectedGrade} onValueChange={setSelectedGrade}>
                    <SelectTrigger className="mt-2">
                      <SelectValue placeholder="Select grade" />
                    </SelectTrigger>
                    <SelectContent>
                      {[5, 6, 7, 8, 9, 10, 11, 12].map((grade) => (
                        <SelectItem key={grade} value={String(grade)}>
                          Grade {grade}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <RadioGroupItem value="board" id="board" />
              <div className="flex-1">
                <Label htmlFor="board" className="font-medium">All {type === 'parents' ? 'Parents' : 'Students'} from a Board</Label>
                {selectionType === 'board' && (
                  <Select value={selectedBoard} onValueChange={setSelectedBoard}>
                    <SelectTrigger className="mt-2">
                      <SelectValue placeholder="Select board" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ICSE">ICSE</SelectItem>
                      <SelectItem value="CBSE">CBSE</SelectItem>
                      <SelectItem value="IGCSE">IGCSE</SelectItem>
                      <SelectItem value="IB">IB</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="flex items-center space-x-3">
              <RadioGroupItem value="all" id="all" />
              <Label htmlFor="all" className="font-medium">
                All {type === 'parents' ? 'Parents' : 'Students'} (entire platform)
              </Label>
            </div>
          </div>
        </RadioGroup>
      </div>

      {recipients.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              <span className="font-medium">Will send to {recipients.length} recipient{recipients.length !== 1 ? 's' : ''}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowRecipientList(!showRecipientList)}
            >
              {showRecipientList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {showRecipientList ? 'Hide' : 'Show'} List
            </Button>
          </div>

          {showRecipientList && (
            <div className="border rounded-lg p-4 max-h-64 overflow-y-auto space-y-2">
              {recipients.map((recipient, index) => (
                <div key={index} className="flex items-center justify-between py-2 border-b last:border-0">
                  <div>
                    <div className="font-medium">{recipient.name}</div>
                    <div className="text-sm text-muted-foreground">{recipient.email}</div>
                  </div>
                  <Badge variant="outline">{recipient.type}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};