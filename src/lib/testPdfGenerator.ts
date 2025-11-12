import jsPDF from "jspdf";
import { supabase } from "@/integrations/supabase/client";

interface TestData {
  id: string;
  title: string;
  description?: string;
  subject: string;
  topic?: string;
  duration_minutes: number;
  total_marks: number;
  scheduled_at?: string;
  board?: string;
  grade?: string;
}

interface Question {
  question_text: string;
  question_type: string;
  marks: number;
  options?: any;
}

interface InstituteSettings {
  institute_name: string;
  logo_url?: string;
  contact_person?: string;
  phone_number?: string;
  watermark_text?: string;
}

// Helper function to add watermark
const addWatermark = (pdf: jsPDF, settings: InstituteSettings, pageWidth: number, pageHeight: number) => {
  if (settings.watermark_text) {
    pdf.setFontSize(80);
    pdf.setTextColor(220, 220, 220);
    pdf.setFont(undefined, "bold");
    pdf.text(
      settings.watermark_text,
      pageWidth / 2,
      pageHeight / 2,
      { align: "center", angle: 45 }
    );
    pdf.setTextColor(0, 0, 0);
  }
};

// Helper function to add header
const addHeader = (pdf: jsPDF, settings: InstituteSettings, pageWidth: number) => {
  let yPos = 20;
  
  // Main institute name
  pdf.setFontSize(22);
  pdf.setFont(undefined, "bold");
  pdf.text(settings.institute_name || "Institute", pageWidth / 2, yPos, {
    align: "center",
  });
  yPos += 8;
  
  // Subtitle if institute name is long enough
  pdf.setFontSize(14);
  pdf.setFont(undefined, "normal");
  const subtitle = settings.institute_name ? settings.institute_name : "";
  if (subtitle.length > 15) {
    pdf.text(subtitle, pageWidth / 2, yPos, { align: "center" });
    yPos += 8;
  }
  
  return yPos + 4;
};

export const generateTestPDF = async (testId: string) => {
  try {
    // Fetch test data
    const { data: test, error: testError } = await supabase
      .from("tests")
      .select("*")
      .eq("id", testId)
      .single();

    if (testError) throw testError;

    // Fetch questions
    const { data: testQuestions, error: questionsError } = await supabase
      .from("test_questions")
      .select(`
        question_id,
        questions(*)
      `)
      .eq("test_id", testId)
      .order("question_order");

    if (questionsError) throw questionsError;

    // Fetch institute settings
    const { data: settings, error: settingsError } = await supabase
      .from("settings")
      .select("institute_name, logo_url, contact_person, phone_number, watermark_text")
      .single();

    if (settingsError) throw settingsError;

    // Generate PDF
    const pdf = new jsPDF();
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    
    // Add watermark to first page
    addWatermark(pdf, settings, pageWidth, pageHeight);
    
    // Add header to first page
    let yPos = addHeader(pdf, settings, pageWidth);

    // Test title
    pdf.setFontSize(16);
    pdf.text(test.title, pageWidth / 2, yPos, { align: "center" });
    yPos += 8;

    // Test details
    pdf.setFontSize(10);
    pdf.setFont(undefined, "normal");
    const details = [];
    if (test.subject) details.push(`Subject: ${test.subject}`);
    if (test.board) details.push(`Board: ${test.board}`);
    if (test.grade) details.push(`Class: ${test.grade}`);
    if (test.duration_minutes) details.push(`Duration: ${test.duration_minutes} min`);
    if (test.total_marks) details.push(`Total Marks: ${test.total_marks}`);

    pdf.text(details.join(" | "), pageWidth / 2, yPos, { align: "center" });
    yPos += 15;

    // Line separator
    pdf.line(20, yPos, pageWidth - 20, yPos);
    yPos += 10;

    // Instructions
    pdf.setFontSize(11);
    pdf.setFont(undefined, "bold");
    pdf.text("Instructions:", 20, yPos);
    yPos += 6;
    pdf.setFont(undefined, "normal");
    pdf.setFontSize(9);
    pdf.text("• Read each question carefully before answering", 22, yPos);
    yPos += 5;
    pdf.text("• Write your answers clearly and legibly", 22, yPos);
    yPos += 5;
    pdf.text("• Manage your time wisely", 22, yPos);
    yPos += 10;

    // Questions
    testQuestions?.forEach((tq: any, index: number) => {
      const question = tq.questions;
      if (!question) return;

      // Check if we need a new page
      if (yPos > pageHeight - 60) {
        pdf.addPage();
        
        // Add watermark to new page
        addWatermark(pdf, settings, pageWidth, pageHeight);
        
        // Add header to new page
        yPos = addHeader(pdf, settings, pageWidth);
      }

      // Question number and marks
      pdf.setFontSize(12);
      pdf.setFont(undefined, "bold");
      pdf.text(
        `Q${index + 1}. (${question.marks} mark${question.marks > 1 ? "s" : ""})`,
        20,
        yPos
      );
      yPos += 7;

      // Question text
      pdf.setFont(undefined, "normal");
      pdf.setFontSize(11);
      const questionLines = pdf.splitTextToSize(question.question_text, pageWidth - 40);
      pdf.text(questionLines, 25, yPos);
      yPos += questionLines.length * 5.5 + 5;

      // Options for MCQ
      if (question.question_type === "mcq" && question.options) {
        pdf.setFontSize(11);
        question.options.forEach((option: any, optIndex: number) => {
          const optionText = `${String.fromCharCode(65 + optIndex)}. ${option.text}`;
          const optionLines = pdf.splitTextToSize(optionText, pageWidth - 50);
          pdf.text(optionLines, 30, yPos);
          yPos += optionLines.length * 5.5 + 3;
        });
      }

      // Answer space
      yPos += 15;
    });

    // Footer on all pages
    const pageCount = pdf.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      pdf.setPage(i);

      // Contact info
      const footerText = [];
      if (settings.contact_person) footerText.push(`Contact: ${settings.contact_person}`);
      if (settings.phone_number) footerText.push(`Phone: ${settings.phone_number}`);

      if (footerText.length > 0) {
        pdf.setFontSize(12);
        pdf.setFont(undefined, "normal");
        pdf.text(footerText.join(" | "), pageWidth / 2, pageHeight - 10, {
          align: "center",
        });
      }

      // Page number
      pdf.setFontSize(10);
      pdf.text(`Page ${i} of ${pageCount}`, pageWidth - 20, pageHeight - 10, {
        align: "right",
      });
    }

    // Download PDF
    pdf.save(`${test.title.replace(/[^a-z0-9]/gi, "_")}.pdf`);

    return { success: true };
  } catch (error: any) {
    console.error("Error generating PDF:", error);
    throw new Error(error.message || "Failed to generate PDF");
  }
};
