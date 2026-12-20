const express = require("express");
const crypto = require("crypto");

const router = express.Router();

// Mock payments are only for local development
router.use((req, res, next) => {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.PAYMENT_MODE !== "mock"
  ) {
    return res.sendStatus(404);
  }

  next();
});

// Create a mock order
router.post("/create-order", (req, res) => {
  const { amount } = req.body;

  if (
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid amount"
    });
  }

  const orderId = `mock_order_${crypto.randomUUID()}`;

  return res.json({
    success: true,
    mock: true,
    order: {
      id: orderId,
      amount,
      currency: "INR"
    }
  });
});

// Simulate payment
router.post("/verify-payment", (req, res) => {
  const { simulateSuccess } = req.body;

  if (typeof simulateSuccess !== "boolean") {
    return res.status(400).json({
      success: false,
      message: "Invalid simulation option"
    });
  }

  return res.json({
    success: simulateSuccess,
    mock: true,
    paymentStatus: simulateSuccess
      ? "mock_success"
      : "mock_failed",
    message: simulateSuccess
      ? "Demo payment successful"
      : "Demo payment failed"
  });
});

module.exports = router;