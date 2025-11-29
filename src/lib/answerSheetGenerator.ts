import jsPDF from "jspdf";
import { supabase } from "@/integrations/supabase/client";

const PRIMARY_FONT = "times";
const BASE_FONT_SIZE = 12;
const LEFT_MARGIN = 20;
const RIGHT_MARGIN = 10;

interface InstituteSettings {
  institute_name: string;
  logo_url?: string;
  contact_person?: string;
  phone_number?: string;
  watermark_text?: string;
  institute_name_color?: string;
  contact_info_color?: string;
  institute_name_font_size?: number;
  contact_info_font_size?: number;
  use_logo_in_watermark?: boolean;
}

const hexToRgb = (hex?: string, fallback: [number, number, number] = [0, 0, 0]) => {
  if (!hex) return fallback;
  const normalized = hex.replace("#", "");
  if (normalized.length === 3) {
    const r = parseInt(normalized[0] + normalized[0], 16);
    const g = parseInt(normalized[1] + normalized[1], 16);
    const b = parseInt(normalized[2] + normalized[2], 16);
    return [r, g, b] as [number, number, number];
  }

  if (normalized.length === 6) {
    const r = parseInt(normalized.substring(0, 2), 16);
    const g = parseInt(normalized.substring(2, 4), 16);
    const b = parseInt(normalized.substring(4, 6), 16);
    if ([r, g, b].every((v) => !Number.isNaN(v))) {
      return [r, g, b] as [number, number, number];
    }
  }

  return fallback;
};

const addCenteredImageToPDF = async (
  pdf: jsPDF,
  imageUrl: string,
  centerX: number,
  yPos: number,
  maxWidth: number,
  maxHeight = 60,
  opacity = 1,
  centerVertically = false,
): Promise<number> => {
  try {
    const response = await fetch(imageUrl);
    const blob = await response.blob();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          let imgWidth = img.width;
          let imgHeight = img.height;
          const aspectRatio = imgWidth / imgHeight;

          if (imgWidth > maxWidth) {
            imgWidth = maxWidth;
            imgHeight = imgWidth / aspectRatio;
          }

          const pdfWidth = imgWidth * 0.26;
          const pdfHeight = imgHeight * 0.26;

          const limitedHeight = pdfHeight > maxHeight ? maxHeight : pdfHeight;
          const finalWidth = pdfHeight > maxHeight ? limitedHeight * aspectRatio : pdfWidth;
          const finalHeight = limitedHeight;

          const xPos = centerX - finalWidth / 2;
          const yCoordinate = centerVertically ? yPos - finalHeight / 2 : yPos;

          const pdfAny = pdf as any;
          const hasGState = typeof pdfAny.setGState === "function" && typeof pdfAny.GState === "function";
          if (hasGState) {
            const previousState = pdfAny.GState({ opacity: 1 });
            const watermarkState = pdfAny.GState({ opacity });
            pdfAny.setGState(watermarkState);
            pdf.addImage(reader.result as string, "JPEG", xPos, yCoordinate, finalWidth, finalHeight);
            pdfAny.setGState(previousState);
          } else {
            pdf.addImage(reader.result as string, "JPEG", xPos, yCoordinate, finalWidth, finalHeight);
          }

          resolve(finalHeight + 5);
        };
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = reader.result as string;
      };
      reader.onerror = () => reject(new Error("Failed to read image"));
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.error("Error loading image:", error);
    return 0;
  }
};

// Helper function to add watermark
const addWatermark = async (pdf: jsPDF, settings: InstituteSettings, pageWidth: number, pageHeight: number) => {
  const centerX = pageWidth / 2;
  const centerY = pageHeight / 2;

  let watermarkLogoHeight = 0;

  if (settings.use_logo_in_watermark && settings.logo_url) {
    watermarkLogoHeight = await addCenteredImageToPDF(pdf, settings.logo_url, centerX, centerY, 360, 210, 0.18, true);
  }

  if (settings.watermark_text) {
    const textY = watermarkLogoHeight ? centerY + watermarkLogoHeight + 360 : centerY;

    pdf.setFontSize(36);
    pdf.setTextColor(220, 220, 220);
    pdf.setFont(PRIMARY_FONT, "bold");
    pdf.text(settings.watermark_text, centerX, centerY, { align: "center", baseline: "middle" });
    pdf.setTextColor(0, 0, 0);
  }
};

// Helper function to add header
const addHeader = async (pdf: jsPDF, settings: InstituteSettings, pageWidth: number) => {
  let yPos = 20;

  if (settings.logo_url) {
    const logoHeight = await addCenteredImageToPDF(pdf, settings.logo_url, pageWidth / 2, yPos, 60, 40);
    yPos += logoHeight;
  }

  // Main institute name
  const [nameR, nameG, nameB] = hexToRgb(settings.institute_name_color, [0, 0, 0]);
  pdf.setTextColor(nameR, nameG, nameB);
  pdf.setFontSize(settings.institute_name_font_size || 22);
  pdf.setFont(PRIMARY_FONT, "bold");
  pdf.text(settings.institute_name || "Institute", pageWidth / 2, yPos, {
    align: "center",
  });
  yPos += 8;

  // Subtitle if institute name is long enough
  pdf.setTextColor(0, 0, 0);
  pdf.setFontSize(14);
  pdf.setFont(PRIMARY_FONT, "normal");
  const subtitle = settings.institute_name ? settings.institute_name : "";
  if (subtitle.length > 15) {
    pdf.text(subtitle, pageWidth / 2, yPos, { align: "center" });
    yPos += 8;
  }

  return yPos + 4;
};

// Helper function to load and add image to PDF
const addImageToPDF = async (
  pdf: jsPDF,
  imageUrl: string,
  xPos: number,
  yPos: number,
  maxWidth: number,
): Promise<number> => {
  try {
    const response = await fetch(imageUrl);
    const blob = await response.blob();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          // Calculate dimensions to fit within maxWidth while maintaining aspect ratio
          let imgWidth = img.width;
          let imgHeight = img.height;
          const aspectRatio = imgWidth / imgHeight;

          if (imgWidth > maxWidth) {
            imgWidth = maxWidth;
            imgHeight = imgWidth / aspectRatio;
          }

          // Convert pixels to PDF units (approximately)
          const pdfWidth = imgWidth * 0.26;
          const pdfHeight = imgHeight * 0.26;

          // Limit max height to prevent overflow
          const maxPdfHeight = 60;
          const finalWidth = pdfHeight > maxPdfHeight ? maxPdfHeight * aspectRatio : pdfWidth;
          const finalHeight = pdfHeight > maxPdfHeight ? maxPdfHeight : pdfHeight;

          pdf.addImage(reader.result as string, "JPEG", xPos, yPos, finalWidth, finalHeight);
          resolve(finalHeight + 5); // Return height used plus margin
        };
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = reader.result as string;
      };
      reader.onerror = () => reject(new Error("Failed to read image"));
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.error("Error loading image:", error);
    return 0;
  }
};

const formatDuration = (durationMinutes?: number) => {
  if (!durationMinutes || durationMinutes <= 0) return "-";

  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  const parts = [] as string[];

  if (hours > 0) {
    parts.push(`${hours} hr${hours > 1 ? "s" : ""}`);
  }

  if (minutes > 0) {
    parts.push(`${minutes} min${minutes > 1 ? "s" : ""}`);
  }

  return parts.join(" ").trim();
};

const getInstructionList = (): string[] => [
  "Answers to this Paper must be written on the paper provided separately.",
  "You will not be allowed to write during the first 15 minutes, which should be spent in reading the question paper.",
  "Attempt all questions. Write the answers in the answer sheet provided for this Paper, beginning each answer on a fresh page.",
  "Attempt all questions from Section A and any four questions from Section B.",
  "All working, including rough work, must be clearly shown and must be done on the same sheet as the rest of the answer.",
  "Omission of essential work will result in the loss of marks.",
  "The intended marks for questions or parts of questions are given in brackets [].",
  "Mathematical tables and graph papers are to be provided by the school.",
];

const setDefaultFont = (pdf: jsPDF) => {
  pdf.setFont(PRIMARY_FONT, "normal");
  pdf.setFontSize(BASE_FONT_SIZE);
};

export const generateAnswerSheetPDF = async (testId: string) => {
  try {
    // Fetch test data
    const { data: test, error: testError } = await supabase.from("tests").select("*").eq("id", testId).single();

    if (testError) throw testError;

    // Fetch questions with answers
    const { data: testQuestions, error: questionsError } = await supabase
      .from("test_questions")
      .select(
        `
        question_id,
        questions(*)
      `,
      )
      .eq("test_id", testId)
      .order("question_order");

    if (questionsError) throw questionsError;

    // Fetch institute settings
    const { data: settings, error: settingsError } = await supabase
      .from("settings")
      .select(
        "institute_name, logo_url, contact_person, phone_number, watermark_text, institute_name_color, contact_info_color, institute_name_font_size, contact_info_font_size, use_logo_in_watermark",
      )
      .single();

    if (settingsError) throw settingsError;

    // Generate PDF
    const pdf = new jsPDF();
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    // Set default font for entire document
    setDefaultFont(pdf);

    // Add watermark to first page
    await addWatermark(pdf, settings, pageWidth, pageHeight);

    // Add header to first page
    let yPos = await addHeader(pdf, settings, pageWidth);
    
    // Reset font after header
    setDefaultFont(pdf);

    // Test title with ANSWER SHEET label
    pdf.setFont(PRIMARY_FONT, "bold");
    pdf.setFontSize(18);
    pdf.text(`${test.title} - ANSWER SHEET`, pageWidth / 2, yPos, { align: "center" });
    yPos += 10;

    // Paper details
    const details: string[] = [];
    if (test.subject) details.push(test.subject);
    if (test.board) details.push(test.board);
    if (test.grade) details.push(`Class ${test.grade}`);
    if (test.topic) details.push(test.topic);

    if (details.length > 0) {
      pdf.setFont(PRIMARY_FONT, "normal");
      pdf.setFontSize(BASE_FONT_SIZE);
      pdf.text(details.join(" | "), pageWidth / 2, yPos, { align: "center" });
      yPos += 8;
    }

    // Time and marks row
    pdf.setFont(PRIMARY_FONT, "bold");
    pdf.setFontSize(BASE_FONT_SIZE);
    const durationText = `Time: ${formatDuration(test.duration_minutes)}`;
    const marksText = `Max Marks: ${test.total_marks || 0}`;
    pdf.text(durationText, 20, yPos);
    pdf.text(marksText, pageWidth - 20, yPos, { align: "right" });
    yPos += 8;

    // Instructions to candidates
    pdf.setFontSize(BASE_FONT_SIZE);
    pdf.text("Instructions to Candidates:", 20, yPos);
    yPos += 7;

    pdf.setFont(PRIMARY_FONT, "normal");
    getInstructionList().forEach((instruction, index) => {
      const instructionText = `${index + 1}. ${instruction}`;
      const lines = pdf.splitTextToSize(instructionText, pageWidth - 40);
      pdf.text(lines, 24, yPos);
      yPos += lines.length * 6;
    });

    yPos += 6;

    // Questions with answers - process sequentially to handle async image loading
    for (let index = 0; index < (testQuestions?.length || 0); index++) {
      const tq = testQuestions[index];
      const question = tq.questions;
      if (!question) continue;

      // Check if we need a new page
      if (yPos > pageHeight - 80) {
        pdf.addPage();

        // Add watermark to new page
        await addWatermark(pdf, settings, pageWidth, pageHeight);

        // Add header to new page
        yPos = await addHeader(pdf, settings, pageWidth);
        
        // Reset font after header
        setDefaultFont(pdf);
      }

      // Question number and marks
      setDefaultFont(pdf);
      pdf.setFont(PRIMARY_FONT, "bold");
      pdf.setFontSize(BASE_FONT_SIZE);
      pdf.text(`Q${index + 1}. (${question.marks} mark${question.marks > 1 ? "s" : ""})`, LEFT_MARGIN, yPos);
      yPos += 7;

      // Question text
      pdf.setFont(PRIMARY_FONT, "normal");
      pdf.setFontSize(BASE_FONT_SIZE);
      const questionLines = pdf.splitTextToSize(question.question_text, pageWidth - LEFT_MARGIN - RIGHT_MARGIN);
      pdf.text(questionLines, LEFT_MARGIN + 5, yPos);
      yPos += questionLines.length * 5.5 + 5;

      // Add image if present
      if (question.image_url) {
        // Check if we need a new page for the image
        if (yPos > pageHeight - 70) {
          pdf.addPage();
          await addWatermark(pdf, settings, pageWidth, pageHeight);
          yPos = await addHeader(pdf, settings, pageWidth);
          setDefaultFont(pdf);
        }

        const imageHeight = await addImageToPDF(pdf, question.image_url, 25, yPos, pageWidth - 50);
        yPos += imageHeight;
      }

      // Options for MCQ with correct answer highlighted
      if (question.question_type === "mcq" && question.options && Array.isArray(question.options)) {
        question.options.forEach((option: any, optIndex: number) => {
          const isCorrect = option.is_correct;
          const optionText = `${String.fromCharCode(65 + optIndex)}. ${option.text}`;

          if (isCorrect) {
            pdf.setFont(PRIMARY_FONT, "bold");
            pdf.setFontSize(BASE_FONT_SIZE);
            pdf.setTextColor(34, 197, 94); // Green color for correct answer
          } else {
            pdf.setFont(PRIMARY_FONT, "normal");
            pdf.setFontSize(BASE_FONT_SIZE);
            pdf.setTextColor(0, 0, 0);
          }

          const optionLines = pdf.splitTextToSize(optionText, pageWidth - LEFT_MARGIN - RIGHT_MARGIN - 10);
          pdf.text(optionLines, LEFT_MARGIN + 10, yPos);

          if (isCorrect) {
            pdf.text(" ✓", pageWidth - 30, yPos);
          }

          yPos += optionLines.length * 5.5 + 3;
        });
        
        // Reset to default after options
        pdf.setTextColor(0, 0, 0);
        setDefaultFont(pdf);
      }

      // Correct answer for non-MCQ questions
      if (question.question_type !== "mcq" && question.correct_answer) {
        pdf.setFont(PRIMARY_FONT, "bold");
        pdf.setFontSize(BASE_FONT_SIZE);
        pdf.setTextColor(34, 197, 94);
        pdf.text("Answer:", LEFT_MARGIN + 10, yPos);
        yPos += 6;
        pdf.setFont(PRIMARY_FONT, "normal");
        pdf.setFontSize(BASE_FONT_SIZE);
        const answerLines = pdf.splitTextToSize(question.correct_answer, pageWidth - LEFT_MARGIN - RIGHT_MARGIN - 10);
        pdf.text(answerLines, LEFT_MARGIN + 10, yPos);
        yPos += answerLines.length * 5 + 3;
        
        // Reset to default after answer
        pdf.setTextColor(0, 0, 0);
        setDefaultFont(pdf);
      }

      // Explanation if available
      if (question.explanation) {
        pdf.setFont(PRIMARY_FONT, "italic");
        pdf.setFontSize(BASE_FONT_SIZE);
        pdf.setTextColor(100, 100, 100);
        pdf.text("Explanation:", LEFT_MARGIN + 10, yPos);
        yPos += 6;
        const explanationLines = pdf.splitTextToSize(question.explanation, pageWidth - LEFT_MARGIN - RIGHT_MARGIN - 10);
        pdf.text(explanationLines, LEFT_MARGIN + 10, yPos);
        yPos += explanationLines.length * 5;
        
        // Reset to default after explanation
        pdf.setTextColor(0, 0, 0);
        setDefaultFont(pdf);
      }

      yPos += 10;
    }

    // Footer on all pages
    const pageCount = pdf.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      pdf.setPage(i);

      // Contact info
      const footerText = [];
      if (settings.contact_person) footerText.push(`Contact: ${settings.contact_person}`);
      if (settings.phone_number) footerText.push(`Phone: ${settings.phone_number}`);

      if (footerText.length > 0) {
        const [contactR, contactG, contactB] = hexToRgb(settings.contact_info_color, [0, 0, 0]);
        pdf.setFontSize(settings.contact_info_font_size || 12);
        pdf.setTextColor(contactR, contactG, contactB);
        pdf.setFont(PRIMARY_FONT, "normal");
        pdf.text(footerText.join(" | "), pageWidth / 2, pageHeight - 10, {
          align: "center",
        });
        pdf.setTextColor(0, 0, 0);
      }

      // Page number
      pdf.setFontSize(10);
      pdf.text(`Page ${i} of ${pageCount}`, pageWidth - 20, pageHeight - 10, {
        align: "right",
      });
    }

    // Download PDF
    pdf.save(`${test.title.replace(/[^a-z0-9]/gi, "_")}_ANSWER_SHEET.pdf`);

    return { success: true };
  } catch (error: any) {
    console.error("Error generating answer sheet PDF:", error);
    throw new Error(error.message || "Failed to generate answer sheet PDF");
  }
};
