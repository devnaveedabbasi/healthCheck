const { GoogleGenerativeAI } = require("@google/generative-ai");

class GeminiService {
  constructor() {
    // Check if API key is available
    if (!process.env.GEMINI_API_KEY) {
      console.error("❌ GEMINI_API_KEY is missing in environment variables");
      throw new Error("Gemini API key is required");
    }

    this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    this.model = this.genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: {
        temperature: 0.1,
        topK: 40,
        topP: 0.95,
        maxOutputTokens: 2048,
      },
    });
  }

  async analyzeHealthReport(reportData) {
    try {
      console.log("🔄 Starting AI analysis for:", {
        type: reportData.type,
        value: reportData.value,
        unit: reportData.unit,
      });

      const prompt = this.createStructuredPrompt(reportData);

      console.log("📤 Sending request to Gemini AI...");
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const analysisText = response.text();

      console.log("📥 Raw AI Response received");
      console.log("Response preview:", analysisText.substring(0, 200) + "...");

      return this.parseAIResponse(analysisText);
    } catch (error) {
      console.error("❌ Gemini AI Error:", error.message);

      // Check for specific API errors
      if (error.message.includes("API_KEY_INVALID")) {
        throw new Error(
          "Invalid Gemini API Key. Please check your environment variables."
        );
      } else if (error.message.includes("QUOTA_EXCEEDED")) {
        throw new Error(
          "Gemini API quota exceeded. Please check your usage limits."
        );
      } else if (error.message.includes("MODEL_NOT_FOUND")) {
        throw new Error("Gemini model not found. Please check the model name.");
      }

      return this.getDefaultAnalysis();
    }
  }

  createStructuredPrompt(reportData) {
    return `ACT AS AN EXPERIENCED MEDICAL DOCTOR. Analyze this health report and provide detailed medical assessment.

PATIENT HEALTH DATA:
- Test Type: ${reportData.type}
- Value: ${reportData.value} ${reportData.unit}
- Date: ${reportData.date}
- Patient Notes: ${reportData.notes || "None"}
- Lab Findings: ${JSON.stringify(reportData.labFindings || {})}

MEDICAL REFERENCE RANGES:
- Blood Pressure: Normal (90/60-120/80 mmHg), Warning (121/81-139/89 mmHg), Critical (≥140/90 or ≤89/59 mmHg)
- Blood Glucose (Fasting): Normal (70-100 mg/dL), Warning (101-125 mg/dL), Critical (≥126 mg/dL or ≤69 mg/dL)
- Cholesterol Total: Normal (<200 mg/dL), Warning (200-239 mg/dL), Critical (≥240 mg/dL)
- BMI: Normal (18.5-24.9), Warning (25-29.9), Critical (≥30 or <18.5)

Provide analysis in this EXACT JSON format:

{
  "diagnosis": "Clear medical diagnosis based on the values",
  "severity": "normal/warning/critical",
  "riskLevel": "low/medium/high",
  "explanation": "Detailed explanation of what these values mean for health",
  "symptoms": ["list", "of", "possible", "symptoms"],
  "causes": ["potential", "causes", "or", "risk factors"],
  "recommendations": ["specific", "medical", "recommendations"],
  "medications": [
    {
      "name": "medicine name if needed",
      "dosage": "recommended dosage",
      "frequency": "how often to take",
      "duration": "treatment duration",
      "instructions": "specific instructions",
      "purpose": "what it treats"
    }
  ],
  "precautions": ["list", "of", "precautions"],
  "dietPlan": ["dietary", "recommendations"],
  "lifestyleChanges": ["lifestyle", "modifications"],
  "emergencySigns": ["warning", "signs", "for", "emergency"],
  "followUp": "recommended follow-up timeline",
  "specialistReferral": "specialist type if needed"
}

IMPORTANT: 
- Base analysis strictly on provided values and medical guidelines
- Be realistic and practical in recommendations
- Only suggest medications when medically necessary
- Return ONLY valid JSON, no additional text

Now analyze the health report:`;
  }

  parseAIResponse(responseText) {
    try {
      console.log("🔍 Parsing AI response...");

      // Clean the response
      let cleanedResponse = responseText.trim();

      // Remove markdown code blocks
      cleanedResponse = cleanedResponse.replace(/```json/g, "");
      cleanedResponse = cleanedResponse.replace(/```/g, "");
      cleanedResponse = cleanedResponse.trim();

      // Find JSON object
      const jsonStart = cleanedResponse.indexOf("{");
      const jsonEnd = cleanedResponse.lastIndexOf("}") + 1;

      if (jsonStart === -1 || jsonEnd === 0) {
        console.error("❌ No JSON object found in response");
        throw new Error("Invalid response format from AI");
      }

      const jsonString = cleanedResponse.substring(jsonStart, jsonEnd);
      console.log("📄 Extracted JSON string");

      const parsedData = JSON.parse(jsonString);
      console.log("✅ Successfully parsed AI response");

      // Validate and format the response
      return this.validateAndFormatResponse(parsedData);
    } catch (error) {
      console.error("❌ Failed to parse AI response:", error.message);
      return this.getDefaultAnalysis();
    }
  }

  validateAndFormatResponse(parsedData) {
    return {
      diagnosis:
        parsedData.diagnosis || "Health analysis based on provided data",
      severity: this.validateSeverity(parsedData.severity),
      riskLevel: this.validateRiskLevel(parsedData.riskLevel),
      explanation:
        parsedData.explanation || "Analysis of your health parameters",
      symptoms: Array.isArray(parsedData.symptoms)
        ? parsedData.symptoms
        : ["Monitor for any symptoms"],
      causes: Array.isArray(parsedData.causes)
        ? parsedData.causes
        : ["Various health factors"],
      recommendations: Array.isArray(parsedData.recommendations)
        ? parsedData.recommendations
        : [
            "Maintain regular health checkups",
            "Follow balanced diet",
            "Exercise regularly",
          ],
      medications: Array.isArray(parsedData.medications)
        ? parsedData.medications
        : [],
      precautions: Array.isArray(parsedData.precautions)
        ? parsedData.precautions
        : ["Avoid processed foods", "Stay hydrated"],
      dietPlan: Array.isArray(parsedData.dietPlan)
        ? parsedData.dietPlan
        : ["Balanced nutrition", "Fresh fruits and vegetables"],
      lifestyleChanges: Array.isArray(parsedData.lifestyleChanges)
        ? parsedData.lifestyleChanges
        : ["Regular physical activity", "Adequate sleep"],
      emergencySigns: Array.isArray(parsedData.emergencySigns)
        ? parsedData.emergencySigns
        : ["Severe chest pain", "Difficulty breathing"],
      followUp: parsedData.followUp || "1 month",
      specialistReferral: parsedData.specialistReferral || "General Physician",
    };
  }

  validateSeverity(severity) {
    const validSeverities = ["normal", "warning", "critical"];
    return validSeverities.includes(severity?.toLowerCase())
      ? severity.toLowerCase()
      : "normal";
  }

  validateRiskLevel(riskLevel) {
    const validRiskLevels = ["low", "medium", "high"];
    return validRiskLevels.includes(riskLevel?.toLowerCase())
      ? riskLevel.toLowerCase()
      : "low";
  }

  getDefaultAnalysis() {
    return {
      diagnosis: "Routine health checkup analysis",
      severity: "normal",
      riskLevel: "low",
      explanation: "Your health parameters are being analyzed",
      symptoms: ["No specific symptoms identified"],
      causes: ["Regular health monitoring"],
      recommendations: [
        "Continue regular health checkups",
        "Maintain balanced diet",
        "Stay physically active",
      ],
      medications: [],
      precautions: [
        "Avoid processed foods",
        "Limit sugar intake",
        "No smoking",
      ],
      dietPlan: [
        "Fresh fruits and vegetables",
        "Whole grains",
        "Lean proteins",
      ],
      lifestyleChanges: [
        "30 minutes daily exercise",
        "7-8 hours sleep",
        "Stress management",
      ],
      emergencySigns: [
        "Severe chest pain",
        "Difficulty breathing",
        "Sudden weakness",
      ],
      followUp: "2-3 months",
      specialistReferral: "General Physician",
    };
  }
}

module.exports = new GeminiService();
