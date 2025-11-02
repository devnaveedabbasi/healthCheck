const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      required: true,
      enum: [
        "Weight",
        "Blood Pressure",
        "Blood Glucose",
        "Blood Sugar",
        "Cholesterol",
        "ECG",
        "X-Ray",
        "MRI",
        "CT Scan",
        "Ultrasound",
        "Other",
      ],
    },
    value: {
      type: String,
      required: true,
    },
    unit: {
      type: String,
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    notes: {
      type: String,
      default: "",
    },
    pdfFile: {
      filename: String,
      originalName: String,
      path: String,
      size: Number,
    },
    status: {
      type: String,
      enum: ["normal", "warning", "critical"],
      default: "normal",
    },
    aiAnalysis: {
      diagnosis: String,
      severity: String,
      riskLevel: String,
      explanation: String,
      symptoms: [String],
      causes: [String],
      recommendations: [String],
      medications: [
        {
          name: String,
          dosage: String,
          frequency: String,
          duration: String,
          instructions: String,
          purpose: String,
        },
      ],
      precautions: [String],
      dietPlan: [String],
      lifestyleChanges: [String],
      emergencySigns: [String],
      followUp: String,
      specialistReferral: String,
      generatedAt: Date,
    },
    labFindings: {
      hemoglobin: String,
      wbcCount: String,
      plateletCount: String,
      liverFunction: String,
      kidneyFunction: String,
      thyroidLevels: String,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Report", reportSchema);
