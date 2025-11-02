const express = require("express");
const {
  signup,
  checkAuth,
  signin,
  signout,
  GetUserDetails,
} = require("../controllers/user.controller");
const { authorized } = require("../middlewares/authorization");

const router = express.Router();

router.post("/signup", signup); // Keep for backward compatibility
router.post("/signout", authorized, signout);
router.post("/signin", signin);
router.get("/check-auth", authorized, checkAuth);
router.get("/details", authorized, GetUserDetails);
module.exports = router;
