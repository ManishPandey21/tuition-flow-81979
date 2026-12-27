import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Save, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const CustomReportBuilder = () => {
  const { toast } = useToast();
  const [reportName, setReportName] = useState("");
  const [reportDescription, setReportDescription] = useState("");
  const [reportType, setReportType] = useState("custom");
  const [category, setCategory] = useState("");
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [filters, setFilters] = useState<Array<{ field: string; operator: string; value: string }>>([]);

  const availableTables = [
    { value: 'students', label: 'Students' },
    { value: 'teachers', label: 'Teachers' },
    { value: 'classes', label: 'Classes' },
    { value: 'test_submissions', label: 'Test Submissions' },
    { value: 'attendance_records', label: 'Attendance Records' },
    { value: 'fee_payments', label: 'Fee Payments' },
    { value: 'assignments', label: 'Assignments' },
  ];

  const columnOptions = {
    students: ['student_id', 'full_name', 'email', 'grade', 'enrollment_status', 'created_at'],
    teachers: ['teacher_id', 'full_name', 'email', 'phone', 'created_at'],
    classes: ['name', 'grade', 'section', 'academic_year'],
    test_submissions: ['student_id', 'test_id', 'percentage', 'status', 'submitted_at'],
    attendance_records: ['student_id', 'attendance_date', 'status', 'notes'],
    fee_payments: ['student_id', 'amount', 'payment_date', 'payment_method'],
    assignments: ['title', 'subject', 'due_date', 'status', 'total_marks'],
  };

  const addFilter = () => {
    setFilters([...filters, { field: '', operator: 'equals', value: '' }]);
  };

  const removeFilter = (index: number) => {
    setFilters(filters.filter((_, i) => i !== index));
  };

  const updateFilter = (index: number, field: string, value: string) => {
    const newFilters = [...filters];
    newFilters[index] = { ...newFilters[index], [field]: value };
    setFilters(newFilters);
  };

  const handleSaveReport = async () => {
    if (!reportName || !category) {
      toast({
        title: "Validation error",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await supabase
        .from('report_configurations')
        .insert({
          name: reportName,
          description: reportDescription,
          report_type: reportType,
          category: category,
          filters: filters,
          columns: selectedColumns,
          created_by: user?.id
        });

      if (error) throw error;

      toast({
        title: "Report saved",
        description: "Your custom report has been saved successfully.",
      });

      // Reset form
      setReportName("");
      setReportDescription("");
      setCategory("");
      setSelectedColumns([]);
      setFilters([]);
    } catch (error) {
      console.error('Error saving report:', error);
      toast({
        title: "Error",
        description: "Failed to save report configuration.",
        variant: "destructive",
      });
    }
  };

  const handleRunReport = () => {
    toast({
      title: "Running report",
      description: "Generating your custom report...",
    });

    // In a real implementation, this would query the database based on the configuration
    setTimeout(() => {
      toast({
        title: "Report generated",
        description: "Your report is ready to download.",
      });
    }, 2000);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Build Custom Report</CardTitle>
          <CardDescription>Create a custom report with your own filters and columns</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Report Details */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="reportName">Report Name *</Label>
              <Input
                id="reportName"
                placeholder="e.g., Monthly Performance Report"
                value={reportName}
                onChange={(e) => setReportName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="category">Category *</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger aria-label="Category">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {availableTables.map(table => (
                    <SelectItem key={table.value} value={table.value}>
                      {table.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Describe what this report shows..."
              value={reportDescription}
              onChange={(e) => setReportDescription(e.target.value)}
              rows={3}
            />
          </div>

          {/* Column Selection */}
          {category && (
            <div className="space-y-3">
              <Label>Select Columns</Label>
              <div className="grid md:grid-cols-3 gap-3">
                {columnOptions[category as keyof typeof columnOptions]?.map((column) => (
                  <div key={column} className="flex items-center space-x-2">
                    <Checkbox
                      id={column}
                      checked={selectedColumns.includes(column)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedColumns([...selectedColumns, column]);
                        } else {
                          setSelectedColumns(selectedColumns.filter(c => c !== column));
                        }
                      }}
                    />
                    <Label htmlFor={column} className="text-sm font-normal cursor-pointer">
                      {column.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Filters</Label>
              <Button variant="outline" size="sm" onClick={addFilter}>
                <Plus className="w-4 h-4 mr-2" />
                Add Filter
              </Button>
            </div>

            {filters.map((filter, index) => (
              <div key={index} className="flex gap-2 items-end">
                <div className="flex-1 space-y-2">
                  <Label className="text-xs">Field</Label>
                  <Select
                    value={filter.field}
                    onValueChange={(value) => updateFilter(index, 'field', value)}
                  >
                    <SelectTrigger aria-label="Field">
                      <SelectValue placeholder="Select field" />
                    </SelectTrigger>
                    <SelectContent>
                      {category && columnOptions[category as keyof typeof columnOptions]?.map((column) => (
                        <SelectItem key={column} value={column}>{column}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex-1 space-y-2">
                  <Label className="text-xs">Operator</Label>
                  <Select
                    value={filter.operator}
                    onValueChange={(value) => updateFilter(index, 'operator', value)}
                  >
                    <SelectTrigger aria-label="Operator">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="equals">Equals</SelectItem>
                      <SelectItem value="not_equals">Not Equals</SelectItem>
                      <SelectItem value="contains">Contains</SelectItem>
                      <SelectItem value="greater_than">Greater Than</SelectItem>
                      <SelectItem value="less_than">Less Than</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex-1 space-y-2">
                  <Label className="text-xs">Value</Label>
                  <Input
                    placeholder="Enter value"
                    value={filter.value}
                    onChange={(e) => updateFilter(index, 'value', e.target.value)}
                  />
                </div>

                <Button aria-label="Remove filter"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeFilter(index)}
                  className="flex-shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button onClick={handleSaveReport}>
              <Save className="w-4 h-4 mr-2" />
              Save Report
            </Button>
            <Button variant="outline" onClick={handleRunReport}>
              <Play className="w-4 h-4 mr-2" />
              Run Report
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default CustomReportBuilder;
