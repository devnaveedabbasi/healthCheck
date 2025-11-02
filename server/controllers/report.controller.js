const Report = require("../models/report.model");
const { ApiError } = require("../utils/apiError");
const { ApiResponse } = require("../utils/apiResponse");
const geminiService = require("../config/geminiService");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const pdfParse = require("pdf-parse");

// Ensure upload directory exists
const uploadDir = "uploads/reports";
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(
      null,
      file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname)
    );
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: function (req, file, cb) {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are allowed"), false);
    }
  },
});

const extractTextFromPDF = async (filePath) => {
  try {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    return data.text;
  } catch (error) {
    console.error("Error extracting text from PDF:", error);
    throw new Error("Failed to extract text from PDF");
  }
};

// Create Health Report
const createReport = async (req, res, next) => {
  try {
    upload.single("pdfFile")(req, res, async function (err) {
      if (err) {
        return next(new ApiError(400, err.message));
      }

      const { type, value, unit, date, notes, labFindings } = req.body;
      const userId = req.user._id;

      // ✅ Validation: if no PDF, then manual fields required
      if (!req.file && (!type || !value)) {
        return next(
          new ApiError(400, "Type and value are required for manual report")
        );
      }

      // ✅ Prepare base report data
      const reportData = {
        type: type || "PDF Report",
        value: value || "N/A",
        unit: unit || "N/A",
        date: date ? new Date(date) : new Date(),
        notes: notes || "",
        labFindings: {},
      };

      // ✅ Parse lab findings safely
      if (labFindings) {
        try {
          reportData.labFindings = JSON.parse(labFindings);
        } catch (error) {
          console.error("Error parsing lab findings:", error);
        }
      }

      // ✅ Add file info if uploaded
      if (req.file) {
        reportData.pdfFile = {
          filename: req.file.filename,
          originalName: req.file.originalname,
          path: req.file.path,
          size: req.file.size,
        };
      }

      try {
        console.log("🔄 Starting AI analysis process...");

        let aiAnalysis;

        // ✅ If PDF uploaded → analyze PDF
        if (req.file) {
          console.log("📄 Analyzing PDF content...");
          try {
            const pdfText = await extractTextFromPDF(req.file.path);
            console.log(
              "✅ PDF text extracted successfully, length:",
              pdfText.length
            );
            aiAnalysis = await geminiService.analyzePDFContent(pdfText);
          } catch (pdfError) {
            console.error("❌ PDF processing failed:", pdfError.message);
            throw new Error("PDF processing failed: " + pdfError.message);
          }
        } else {
          // ✅ Otherwise → analyze manual entry
          aiAnalysis = await geminiService.analyzeHealthReport(reportData);
        }

        console.log("✅ AI Analysis completed:", {
          diagnosis: aiAnalysis.english.diagnosis,
          severity: aiAnalysis.english.severity,
          riskLevel: aiAnalysis.english.riskLevel,
        });

        // ✅ Create report in DB
        const report = await Report.create({
          user: userId,
          ...reportData,
          status: aiAnalysis.english.severity,
          aiAnalysis,
        });

        await report.populate("user", "fullName email age gender");

        return res.status(201).json(
          new ApiResponse(
            201,
            {
              report,
              aiSummary: {
                diagnosis: aiAnalysis.english.diagnosis,
                severity: aiAnalysis.english.severity,
                riskLevel: aiAnalysis.english.riskLevel,
                followUp: aiAnalysis.english.followUp,
                medicationsCount: aiAnalysis.english.medications.length,
              },
            },
            "Health report created successfully with AI analysis"
          )
        );
      } catch (aiError) {
        console.error("❌ AI Analysis failed:", aiError.message);

        const fallbackAnalysis = geminiService.getDefaultBilingualAnalysis();

        const report = await Report.create({
          user: userId,
          ...reportData,
          status: "normal",
          aiAnalysis: fallbackAnalysis,
        });

        await report.populate("user", "fullName email");

        return res.status(201).json(
          new ApiResponse(
            201,
            {
              report,
              note: "Report created but AI analysis failed. Please try again.",
            },
            "Health report created (AI analysis pending)"
          )
        );
      }
    });
  } catch (error) {
    console.error("🚨 Create report error:", error);
    next(error);
  }
};

// Get User Reports with enhanced filtering
const getUserReports = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 10, type, status } = req.query;

    const filter = { user: userId };

    // Add filters if provided
    if (type && type !== "all") {
      filter.type = type;
    }
    if (status && status !== "all") {
      filter.status = status;
    }

    const reports = await Report.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .populate("user", "fullName email age gender");

    const total = await Report.countDocuments(filter);

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          reports,
          totalPages: Math.ceil(total / limit),
          currentPage: parseInt(page),
          totalReports: total,
          hasNextPage: page < Math.ceil(total / limit),
          hasPrevPage: page > 1,
        },
        "Reports fetched successfully"
      )
    );
  } catch (error) {
    next(error);
  }
};

// Get Single Report by ID
const getReportById = async (req, res, next) => {
  try {
    const { reportId } = req.params;
    const userId = req.user._id;

    const report = await Report.findOne({
      _id: reportId,
      user: userId,
    }).populate("user", "fullName email age gender");

    if (!report) {
      return next(new ApiError(404, "Report not found"));
    }

    return res
      .status(200)
      .json(
        new ApiResponse(200, { report }, "Report details fetched successfully")
      );
  } catch (error) {
    next(error);
  }
};

// Get Reports Summary
const getReportsSummary = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const totalReports = await Report.countDocuments({ user: userId });
    const criticalReports = await Report.countDocuments({
      user: userId,
      status: "critical",
    });
    const warningReports = await Report.countDocuments({
      user: userId,
      status: "warning",
    });
    const normalReports = await Report.countDocuments({
      user: userId,
      status: "normal",
    });

    // Calculate health score (0-100)
    const healthScore = Math.max(
      0,
      100 - (criticalReports * 15 + warningReports * 5)
    );

    // Get recent report types
    const recentReports = await Report.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(5)
      .select("type status date");

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          totalReports,
          criticalReports,
          warningReports,
          normalReports,
          healthScore,
          recentReports,
        },
        "Reports summary fetched successfully"
      )
    );
  } catch (error) {
    next(error);
  }
};

// Delete Report
const deleteReport = async (req, res, next) => {
  try {
    const { reportId } = req.params;
    const userId = req.user._id;

    const report = await Report.findOneAndDelete({
      _id: reportId,
      user: userId,
    });

    if (!report) {
      return next(new ApiError(404, "Report not found"));
    }

    return res
      .status(200)
      .json(new ApiResponse(200, null, "Report deleted successfully"));
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createReport,
  getUserReports,
  getReportById,
  getReportsSummary,
  deleteReport,
};
