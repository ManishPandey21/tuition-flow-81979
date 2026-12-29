import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Percent, IndianRupee } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { rupeeText } from "@/lib/feeBalance";
import { DiscountStudents } from "./DiscountStudents";

type Discount = {
  id: string;
  name: string;
  description: string;
  discount_type: string;
  discount_value: number;
  is_active: boolean;
};

const FEE_TYPES = ["tuition", "exam", "library", "transport", "sports", "laboratory", "other"];

export const DiscountManagement = () => {
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [assigning, setAssigning] = useState<Discount | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [newDiscount, setNewDiscount] = useState({
    name: "",
    description: "",
    discount_type: "percentage",
    discount_value: "",
    applicable_fee_types: [] as string[],
  });

  useEffect(() => {
    fetchDiscounts();
  }, []);

  const fetchDiscounts = async () => {
    try {
      const { data, error } = await supabase
        .from("fee_discounts")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setDiscounts(data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load discounts",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const createDiscount = async () => {
    if (!newDiscount.name || !newDiscount.discount_value) {
      toast({
        title: "Validation Error",
        description: "Name and discount value are required",
        variant: "destructive",
      });
      return;
    }

    const value = Number(newDiscount.discount_value);
    if (!(value > 0) || (newDiscount.discount_type === "percentage" && value > 100)) {
      toast({ title: "Check the discount", description: "Enter a value above 0. A percentage cannot pass 100.", variant: "destructive" });
      return;
    }

    try {
      const { error } = await supabase.from("fee_discounts").insert([
        {
          name: newDiscount.name,
          description: newDiscount.description,
          discount_type: newDiscount.discount_type as "percentage" | "fixed_amount",
          discount_value: value,
          applicable_fee_types: newDiscount.applicable_fee_types.length > 0 
            ? newDiscount.applicable_fee_types as ("tuition" | "exam" | "library" | "transport" | "sports" | "laboratory" | "other")[]
            : null,
        },
      ]);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Discount created successfully",
      });

      setIsCreateOpen(false);
      setNewDiscount({
        name: "",
        description: "",
        discount_type: "percentage",
        discount_value: "",
        applicable_fee_types: [],
      });
      fetchDiscounts();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create discount",
        variant: "destructive",
      });
    }
  };

  const deleteDiscount = async (id: string) => {
    if (!confirm("Delete this discount? It will be removed from all students.")) return;

    try {
      const { error } = await supabase.from("fee_discounts").delete().eq("id", id);
      if (error) throw error;

      toast({
        title: "Success",
        description: "Discount deleted",
      });

      fetchDiscounts();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete discount",
        variant: "destructive",
      });
    }
  };

  const toggleActive = async (discount: Discount) => {
    try {
      const { error } = await supabase
        .from("fee_discounts")
        .update({ is_active: !discount.is_active })
        .eq("id", discount.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: `Discount ${!discount.is_active ? "activated" : "deactivated"}`,
      });

      fetchDiscounts();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update status",
        variant: "destructive",
      });
    }
  };

  const toggleFeeType = (type: string) => {
    setNewDiscount(prev => ({
      ...prev,
      applicable_fee_types: prev.applicable_fee_types.includes(type)
        ? prev.applicable_fee_types.filter(t => t !== type)
        : [...prev.applicable_fee_types, type]
    }));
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
        <CardTitle>Discounts & Scholarships</CardTitle>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Create Discount
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Discount/Scholarship</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Name</Label>
                <Input
                  value={newDiscount.name}
                  onChange={(e) => setNewDiscount({ ...newDiscount, name: e.target.value })}
                  placeholder="e.g., Merit Scholarship, Sibling Discount"
                />
              </div>

              <div>
                <Label>Description</Label>
                <Textarea
                  value={newDiscount.description}
                  onChange={(e) => setNewDiscount({ ...newDiscount, description: e.target.value })}
                  placeholder="Optional description"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Discount Type</Label>
                  <Select
                    value={newDiscount.discount_type}
                    onValueChange={(v) => setNewDiscount({ ...newDiscount, discount_type: v })}
                  >
                    <SelectTrigger aria-label="Discount Type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percentage">Percentage (%)</SelectItem>
                      <SelectItem value="fixed_amount">Fixed Amount</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Value</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={newDiscount.discount_value}
                    onChange={(e) => setNewDiscount({ ...newDiscount, discount_value: e.target.value })}
                    placeholder={newDiscount.discount_type === "percentage" ? "e.g., 10" : "e.g., 500.00"}
                  />
                </div>
              </div>

              <div>
                <Label>Applicable Fee Types (Optional)</Label>
                <p className="text-xs text-muted-foreground mb-2">Leave empty to apply to all fees</p>
                <div className="grid grid-cols-2 gap-2">
                  {FEE_TYPES.map((type) => (
                    <label key={type} className="flex items-center gap-2 p-2 rounded hover:bg-muted cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newDiscount.applicable_fee_types.includes(type)}
                        onChange={() => toggleFeeType(type)}
                        className="w-4 h-4"
                      />
                      <span className="text-sm capitalize">{type}</span>
                    </label>
                  ))}
                </div>
              </div>

              <Button onClick={createDiscount} className="w-full">
                Create Discount
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Choose the students for a discount and it is taken off every new charge they get, including each month's fee. Charges already made do not change.
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {discounts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  No discounts found. Create your first discount.
                </TableCell>
              </TableRow>
            ) : (
              discounts.map((discount) => (
                <TableRow key={discount.id}>
                  <TableCell className="font-medium">{discount.name}</TableCell>
                  <TableCell>
                    {discount.discount_type === "percentage" ? (
                      <Badge variant="outline" className="gap-1">
                        <Percent className="w-3 h-3" />
                        Percentage
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <IndianRupee className="w-3 h-3" />
                        Fixed
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {discount.discount_type === "percentage"
                      ? `${discount.discount_value}%`
                      : rupeeText(discount.discount_value)}
                  </TableCell>
                  <TableCell>
                    <Badge className={discount.is_active ? "bg-green-500/10 text-green-700" : "bg-muted"}>
                      {discount.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="sm" onClick={() => setAssigning(discount)}>Students</Button>
                    <Button variant="outline" size="sm" onClick={() => toggleActive(discount)}>
                      {discount.is_active ? "Deactivate" : "Activate"}
                    </Button>
                    <Button aria-label={`Delete discount ${discount.name}`} variant="ghost" size="sm" onClick={() => deleteDiscount(discount.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {assigning && <DiscountStudents discount={assigning} onClose={() => setAssigning(null)} />}
      </CardContent>
    </Card>
  );
};
