import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Edit, Trash2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { academicYear } from "@/lib/academicYear";

type FeeStructure = {
  id: string;
  name: string;
  description: string;
  grade: string;
  academic_year: string;
  is_active: boolean;
  due_days: number;
  fee_structure_items: {
    id: string;
    fee_type: string;
    amount: number;
    frequency: string;
  }[];
};

type FeeItem = {
  id?: string;
  fee_type: string;
  fee_name: string;
  amount: string;
  frequency: string;
  is_mandatory: boolean;
};

const FEE_TYPES = ["tuition", "exam", "library", "transport", "sports", "laboratory", "other"];
const FREQUENCIES = ["monthly", "quarterly", "annual", "one_time"];

export const FeeStructures = () => {
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [selectedStructure, setSelectedStructure] = useState<FeeStructure | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [originalItemIds, setOriginalItemIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [loadingStructureId, setLoadingStructureId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [newStructure, setNewStructure] = useState({
    name: "",
    description: "",
    grade: "",
    academic_year: academicYear(),
    due_days: "30",
  });

  const [feeItems, setFeeItems] = useState<FeeItem[]>([
    { fee_type: "tuition", fee_name: "Tuition Fee", amount: "", frequency: "monthly", is_mandatory: true },
  ]);

  useEffect(() => {
    fetchStructures();
  }, []);

  const fetchStructures = async () => {
    try {
      const { data, error } = await supabase
        .from("fee_structures")
        .select("*, fee_structure_items(id, fee_type, amount, frequency)")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setStructures(data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load fee structures",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const openCreate = () => {
    setSelectedStructure(null);
    setOriginalItemIds([]);
    setNewStructure({ name: "", description: "", grade: "", academic_year: academicYear(), due_days: "30" });
    setFeeItems([{ fee_type: "tuition", fee_name: "Tuition Fee", amount: "", frequency: "monthly", is_mandatory: true }]);
    setIsCreateOpen(true);
  };

  const editStructure = async (structure: FeeStructure) => {
    setLoadingStructureId(structure.id);
    try {
      const { data, error } = await supabase.from("fee_structure_items")
        .select("*").eq("fee_structure_id", structure.id).order("created_at");
      if (error) throw error;
      setSelectedStructure(structure);
      setNewStructure({ name: structure.name, description: structure.description || "", grade: structure.grade || "", academic_year: structure.academic_year, due_days: String(structure.due_days) });
      setOriginalItemIds((data || []).map(item => item.id));
      setFeeItems((data || []).map(item => ({
        id: item.id, fee_type: item.fee_type, fee_name: item.fee_name,
        amount: String(item.amount), frequency: item.frequency, is_mandatory: item.is_mandatory ?? false,
      })));
      setIsCreateOpen(true);
    } catch {
      toast({ title: "Error", description: "Failed to load fee structure items", variant: "destructive" });
    } finally {
      setLoadingStructureId(null);
    }
  };

  const createStructure = async () => {
    if (isSaving) return;
    if (!newStructure.name.trim() || !newStructure.academic_year.trim()) {
      toast({
        title: "Validation Error",
        description: "Name and academic year are required",
        variant: "destructive",
      });
      return;
    }

    const dueDays = Number(newStructure.due_days);
    if (!newStructure.due_days.trim() || !Number.isInteger(dueDays) || dueDays < 0 || dueDays > 365) {
      toast({ title: "Check the due date", description: "Enter a whole number of days from 0 to 365", variant: "destructive" });
      return;
    }

    if (feeItems.some(item => !item.fee_name.trim() || item.amount.trim() === "" || !Number.isFinite(Number(item.amount)) || Number(item.amount) < 0)) {
      toast({ title: "Validation Error", description: "Each fee item needs a name and a valid non-negative amount", variant: "destructive" });
      return;
    }

    setIsSaving(true);
    try {
      const details = { ...newStructure, due_days: dueDays, grade: newStructure.grade === "all" ? "" : newStructure.grade, name: newStructure.name.trim(), academic_year: newStructure.academic_year.trim() };
      const { data: structure, error: structureError } = selectedStructure
        ? await supabase.from("fee_structures").update(details).eq("id", selectedStructure.id).select().single()
        : await supabase
        .from("fee_structures")
        .insert([details])
        .select()
        .single();

      if (structureError) throw structureError;

      const validItems = feeItems;
      if (validItems.length > 0) {
        const items = validItems.map(item => ({
          fee_structure_id: structure.id,
          fee_type: item.fee_type as "tuition" | "exam" | "library" | "transport" | "sports" | "laboratory" | "other",
          fee_name: item.fee_name.trim(),
          amount: parseFloat(item.amount),
          frequency: item.frequency as "monthly" | "quarterly" | "annual" | "one_time",
          is_mandatory: item.is_mandatory,
        }));

        for (const [index, item] of items.entries()) {
          const id = validItems[index].id;
          const { data: savedItem, error: itemsError } = id
            ? await supabase.from("fee_structure_items").update(item).eq("id", id).eq("fee_structure_id", structure.id).select().single()
            : await supabase.from("fee_structure_items").insert(item).select().single();
          if (itemsError) throw itemsError;
          if (!id && savedItem) {
            validItems[index].id = savedItem.id;
            setFeeItems(current => current.map((entry, i) => i === index ? { ...entry, id: savedItem.id } : entry));
          }
        }
      }
      const removedIds = originalItemIds.filter(id => !feeItems.some(item => item.id === id));
      if (removedIds.length > 0) {
        const { data: deleted, error } = await supabase.from("fee_structure_items").delete()
          .eq("fee_structure_id", structure.id).in("id", removedIds).select("id");
        if (error) throw error;
        if (deleted?.length !== removedIds.length) throw new Error("Some fee items could not be removed. Please reload and try again.");
      }

      toast({
        title: "Success",
        description: selectedStructure ? "Fee structure updated successfully" : "Fee structure created successfully",
      });

      setIsCreateOpen(false);
      setNewStructure({ name: "", description: "", grade: "", academic_year: academicYear(), due_days: "30" });
      setFeeItems([{ fee_type: "tuition", fee_name: "Tuition Fee", amount: "", frequency: "monthly", is_mandatory: true }]);
      fetchStructures();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save fee structure",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const deleteStructure = async (id: string) => {
    if (!confirm("Delete this fee structure? All associated data will be removed.")) return;

    try {
      const { error } = await supabase.from("fee_structures").delete().eq("id", id);
      if (error) throw error;

      toast({
        title: "Success",
        description: "Fee structure deleted",
      });

      fetchStructures();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete fee structure",
        variant: "destructive",
      });
    }
  };

  const toggleActive = async (structure: FeeStructure) => {
    try {
      const { error } = await supabase
        .from("fee_structures")
        .update({ is_active: !structure.is_active })
        .eq("id", structure.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: `Fee structure ${!structure.is_active ? "activated" : "deactivated"}`,
      });

      fetchStructures();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update status",
        variant: "destructive",
      });
    }
  };

  const addFeeItem = () => {
    setFeeItems([
      ...feeItems,
      { fee_type: "other", fee_name: "", amount: "", frequency: "monthly", is_mandatory: false },
    ]);
  };

  const removeFeeItem = (index: number) => {
    setFeeItems(feeItems.filter((_, i) => i !== index));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Fee Structure Templates</CardTitle>
        <Dialog open={isCreateOpen} onOpenChange={(open) => { if (!isSaving) setIsCreateOpen(open); }}>
            <Button onClick={openCreate}>
              <Plus className="w-4 h-4 mr-2" />
              Create Fee Structure
            </Button>
          <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedStructure ? "Edit Fee Structure" : "Create Fee Structure"}</DialogTitle>
            </DialogHeader>
            <fieldset disabled={isSaving} className="space-y-6">
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="fee-structure-name">Structure Name</Label>
                  <Input
                    id="fee-structure-name"
                    value={newStructure.name}
                    onChange={(e) => setNewStructure({ ...newStructure, name: e.target.value })}
                    placeholder="e.g., Grade 10 - Science Stream"
                  />
                </div>
                <div>
                  <Label htmlFor="fee-structure-year">Academic Year</Label>
                  <Input
                    id="fee-structure-year"
                    value={newStructure.academic_year}
                    onChange={(e) => setNewStructure({ ...newStructure, academic_year: e.target.value })}
                    placeholder="e.g., 2024"
                  />
                </div>
              </div>

              <div>
                <Label>Grade</Label>
                <Select value={newStructure.grade} onValueChange={(v) => setNewStructure({ ...newStructure, grade: v })}>
                  <SelectTrigger aria-label="Grade">
                    <SelectValue placeholder="Select grade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All grades</SelectItem>
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"].map((g) => (
                      <SelectItem key={g} value={g}>
                        Grade {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="fee-structure-due">Days to pay</Label>
                <Input
                  id="fee-structure-due"
                  type="number"
                  min={0}
                  max={365}
                  value={newStructure.due_days}
                  onChange={(e) => setNewStructure({ ...newStructure, due_days: e.target.value })}
                />
                <p className="mt-1 text-sm text-muted-foreground">New charges are due this many days after they are assigned. Charges already made keep their due date.</p>
              </div>

              <div>
                <Label>Description</Label>
                <Textarea aria-label="Description"
                  value={newStructure.description}
                  onChange={(e) => setNewStructure({ ...newStructure, description: e.target.value })}
                  placeholder="Optional description"
                />
              </div>

              <div className="border-t pt-4">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-semibold">Fee Items</h4>
                  <Button variant="outline" size="sm" onClick={addFeeItem}>
                    <Plus className="w-4 h-4 mr-1" />
                    Add Item
                  </Button>
                </div>

                <div className="space-y-3">
                  {feeItems.map((item, index) => (
                    <div key={item.id || index} className="grid grid-cols-12 gap-2 items-end p-3 rounded-lg bg-muted">
                      <div className="col-span-3">
                        <Label className="text-xs">Type</Label>
                        <Select
                          value={item.fee_type}
                          onValueChange={(v) => {
                            const updated = [...feeItems];
                            updated[index].fee_type = v;
                            setFeeItems(updated);
                          }}
                        >
                          <SelectTrigger className="h-9" aria-label="Type">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {FEE_TYPES.map((type) => (
                              <SelectItem key={type} value={type}>
                                {type}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="col-span-3">
                        <Label className="text-xs">Name</Label>
                        <Input
                          className="h-9"
                          value={item.fee_name}
                          onChange={(e) => {
                            const updated = [...feeItems];
                            updated[index].fee_name = e.target.value;
                            setFeeItems(updated);
                          }}
                          placeholder="Fee name"
                        />
                      </div>

                      <div className="col-span-2">
                        <Label className="text-xs">Amount</Label>
                        <Input
                          className="h-9"
                          type="number"
                          value={item.amount}
                          onChange={(e) => {
                            const updated = [...feeItems];
                            updated[index].amount = e.target.value;
                            setFeeItems(updated);
                          }}
                          placeholder="0.00"
                        />
                      </div>

                      <div className="col-span-3">
                        <Label className="text-xs">Frequency</Label>
                        <Select
                          value={item.frequency}
                          onValueChange={(v) => {
                            const updated = [...feeItems];
                            updated[index].frequency = v;
                            setFeeItems(updated);
                          }}
                        >
                          <SelectTrigger className="h-9" aria-label="Frequency">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {FREQUENCIES.map((freq) => (
                              <SelectItem key={freq} value={freq}>
                                {freq}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="col-span-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9"
                          aria-label={`Remove fee item ${index + 1}`}
                          onClick={() => removeFeeItem(index)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <Button onClick={createStructure} disabled={isSaving} className="w-full">
                {isSaving ? "Saving…" : selectedStructure ? "Save Changes" : "Create Fee Structure"}
              </Button>
            </fieldset>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Grade</TableHead>
              <TableHead>Fee Type</TableHead>
              <TableHead className="text-right">Fee Amount</TableHead>
              <TableHead>Academic Year</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {structures.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  No fee structures found. Create your first fee structure.
                </TableCell>
              </TableRow>
            ) : (
              structures.map((structure) => (
                <TableRow key={structure.id}>
                  <TableCell className="font-medium">{structure.name}</TableCell>
                  <TableCell>{structure.grade ? `Grade ${structure.grade}` : "All"}</TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      {structure.fee_structure_items.length > 0 ? structure.fee_structure_items.map(item => (
                        <div key={item.id} className="capitalize whitespace-nowrap">{item.fee_type}</div>
                      )) : "—"}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="space-y-1">
                      {structure.fee_structure_items.length > 0 ? structure.fee_structure_items.map(item => (
                        <div key={item.id} className="whitespace-nowrap">
                          {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(item.amount)}
                          <span className="text-muted-foreground"> / {item.frequency.replace(/_/g, " ")}</span>
                        </div>
                      )) : "—"}
                    </div>
                  </TableCell>
                  <TableCell>{structure.academic_year}</TableCell>
                  <TableCell>
                    <Badge
                      className={structure.is_active ? "bg-green-500/10 text-green-700" : "bg-muted"}
                    >
                      {structure.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="sm" disabled={loadingStructureId !== null} onClick={() => editStructure(structure)} aria-label={`Edit ${structure.name}`}>
                      <Edit className="w-4 h-4 mr-1" />
                      {loadingStructureId === structure.id ? "Loading…" : "Edit"}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => toggleActive(structure)}>
                      {structure.is_active ? "Deactivate" : "Activate"}
                    </Button>
                    <Button aria-label={`Delete fee structure ${structure.name}`} variant="ghost" size="sm" onClick={() => deleteStructure(structure.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};
