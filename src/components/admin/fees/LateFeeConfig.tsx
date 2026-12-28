import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Clock } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { rupeeText } from "@/lib/feeBalance";
import { dateText } from "@/lib/feeDocuments";

type LateFeeConfig = {
  id: string;
  fee_structure_id: string;
  grace_period_days: number;
  late_fee_type: string;
  late_fee_value: number;
  max_late_fee: number;
  is_active: boolean;
  applies_from: string;
  fee_structures?: { name: string } | null;
};

type FeeStructure = {
  id: string;
  name: string;
};

export const LateFeeConfig = () => {
  const [configs, setConfigs] = useState<LateFeeConfig[]>([]);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [newConfig, setNewConfig] = useState({
    fee_structure_id: "",
    grace_period_days: "5",
    late_fee_type: "percentage",
    late_fee_value: "",
    max_late_fee: "",
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [configsRes, structuresRes] = await Promise.all([
        supabase.from("late_fee_config").select("*, fee_structures(name)"),
        supabase.from("fee_structures").select("id, name").eq("is_active", true),
      ]);

      if (configsRes.error) throw configsRes.error;
      if (structuresRes.error) throw structuresRes.error;

      setConfigs(configsRes.data || []);
      setStructures(structuresRes.data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load late fee configurations",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const createConfig = async () => {
    if (!newConfig.fee_structure_id || !newConfig.late_fee_value) {
      toast({
        title: "Validation Error",
        description: "Fee structure and late fee value are required",
        variant: "destructive",
      });
      return;
    }

    const value = Number(newConfig.late_fee_value);
    const grace = Number(newConfig.grace_period_days);
    const max = Number(newConfig.max_late_fee || 0);
    if (!(value > 0) || (newConfig.late_fee_type === "percentage" && value > 100) || !Number.isInteger(grace) || grace < 0 || max < 0) {
      toast({
        title: "Check the late fee",
        description: "The late fee must be above 0, a percentage cannot pass 100, and the grace period must be whole days.",
        variant: "destructive",
      });
      return;
    }

    try {
      const { error } = await supabase.from("late_fee_config").insert([
        {
          fee_structure_id: newConfig.fee_structure_id,
          grace_period_days: grace,
          late_fee_type: newConfig.late_fee_type as "percentage" | "fixed_amount",
          late_fee_value: value,
          max_late_fee: max || null,
        },
      ]);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Late fee configuration created",
      });

      setIsCreateOpen(false);
      setNewConfig({
        fee_structure_id: "",
        grace_period_days: "5",
        late_fee_type: "percentage",
        late_fee_value: "",
        max_late_fee: "",
      });
      fetchData();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create configuration",
        variant: "destructive",
      });
    }
  };

  const deleteConfig = async (id: string) => {
    if (!confirm("Delete this late fee configuration?")) return;

    try {
      const { error } = await supabase.from("late_fee_config").delete().eq("id", id);
      if (error) throw error;

      toast({
        title: "Success",
        description: "Configuration deleted",
      });

      fetchData();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete configuration",
        variant: "destructive",
      });
    }
  };

  const toggleActive = async (config: LateFeeConfig) => {
    try {
      const { error } = await supabase
        .from("late_fee_config")
        .update({ is_active: !config.is_active })
        .eq("id", config.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: `Configuration ${!config.is_active ? "activated" : "deactivated"}`,
      });

      fetchData();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update status",
        variant: "destructive",
      });
    }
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
        <CardTitle>Late Fee Configuration</CardTitle>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Add Configuration
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Configure Late Fee</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Fee Structure</Label>
                <Select
                  value={newConfig.fee_structure_id}
                  onValueChange={(v) => setNewConfig({ ...newConfig, fee_structure_id: v })}
                >
                  <SelectTrigger aria-label="Fee Structure">
                    <SelectValue placeholder="Select fee structure" />
                  </SelectTrigger>
                  <SelectContent>
                    {structures.map((structure) => (
                      <SelectItem key={structure.id} value={structure.id}>
                        {structure.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Grace Period (Days)</Label>
                <Input
                  type="number"
                  value={newConfig.grace_period_days}
                  onChange={(e) => setNewConfig({ ...newConfig, grace_period_days: e.target.value })}
                  placeholder="Number of days before late fee applies"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Late Fee Type</Label>
                  <Select
                    value={newConfig.late_fee_type}
                    onValueChange={(v) => setNewConfig({ ...newConfig, late_fee_type: v })}
                  >
                    <SelectTrigger aria-label="Late Fee Type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percentage">Percentage (%)</SelectItem>
                      <SelectItem value="fixed_amount">Fixed Amount</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Late Fee Value</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={newConfig.late_fee_value}
                    onChange={(e) => setNewConfig({ ...newConfig, late_fee_value: e.target.value })}
                    placeholder={newConfig.late_fee_type === "percentage" ? "e.g., 5" : "e.g., 50.00"}
                  />
                </div>
              </div>

              <div>
                <Label>Maximum Late Fee (Optional)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={newConfig.max_late_fee}
                  onChange={(e) => setNewConfig({ ...newConfig, max_late_fee: e.target.value })}
                  placeholder="Cap on late fee amount"
                />
              </div>

              <Button onClick={createConfig} className="w-full">
                Create Configuration
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Once a day, an unpaid charge past its due date and grace period gets the late fee added to its bill, once. A percentage is taken
          from the amount still owed. A rule covers charges due on or after the day you switch it on. To cancel one, edit the student's fee under Assignment.
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fee Structure</TableHead>
              <TableHead>Grace Period</TableHead>
              <TableHead>Late Fee</TableHead>
              <TableHead>Max Fee</TableHead>
              <TableHead>For charges due from</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {configs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  No late fee configurations found.
                </TableCell>
              </TableRow>
            ) : (
              configs.map((config) => (
                <TableRow key={config.id}>
                  <TableCell className="font-medium">
                    {config.fee_structures?.name || "All fee plans"}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Clock className="w-4 h-4 text-muted-foreground" />
                      {config.grace_period_days} days
                    </div>
                  </TableCell>
                  <TableCell>
                    {config.late_fee_type === "percentage"
                      ? `${config.late_fee_value}%`
                      : rupeeText(config.late_fee_value)}
                  </TableCell>
                  <TableCell>
                    {config.max_late_fee ? rupeeText(config.max_late_fee) : "No cap"}
                  </TableCell>
                  <TableCell>{config.is_active ? dateText(config.applies_from) : "-"}</TableCell>
                  <TableCell>
                    <Badge className={config.is_active ? "bg-green-500/10 text-green-700" : "bg-muted"}>
                      {config.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button variant="outline" size="sm" onClick={() => toggleActive(config)}>
                      {config.is_active ? "Deactivate" : "Activate"}
                    </Button>
                    <Button aria-label="Delete late fee rule" variant="ghost" size="sm" onClick={() => deleteConfig(config.id)}>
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
