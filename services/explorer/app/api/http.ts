import axios, { AxiosError } from "axios";
import { config } from "../config";

export const api = axios.create({
  baseURL: config.api.baseUrl,
  timeout: 30_000,
});

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    // Enhance error messages based on status codes
    if (error.response) {
      const status = error.response.status;
      const originalMessage = error.message;

      switch (status) {
        case 400:
          error.message = "Invalid request. Please check your input.";
          break;
        case 403:
          error.message = "Access forbidden.";
          break;
        case 404:
          error.message = "The requested resource was not found.";
          break;
        case 429:
          error.message = "Too many requests. Please try again later.";
          break;
        case 500:
        case 502:
        case 503:
        case 504:
          error.message = "Server error. Please try again later.";
          break;
        default:
          error.message = originalMessage;
      }
    } else if (error.code === "ECONNABORTED") {
      error.message = "Request timed out. Please try again.";
    } else if (!navigator.onLine) {
      error.message = "No internet connection.";
    }

    return Promise.reject(error);
  }
);
