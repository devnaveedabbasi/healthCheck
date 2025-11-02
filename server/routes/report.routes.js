const express = require("express");
const router = express.Router();
const {
  createReport,
  getUserReports,
  getReportById,
  getReportsSummary,
  deleteReport,
} = require("../controllers/report.controller");
const { authorized } = require("../middlewares/authorization");

// All routes are protected
router.use(authorized);

router.post("/", createReport);
router.get("/", getUserReports);
router.get("/summary", getReportsSummary);
router.get("/:reportId", getReportById);
router.delete("/:reportId", deleteReport);

module.exports = router;
