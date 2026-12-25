"use client";

import {
  createChatAction,
  deleteChatAction,
  getBillingSummaryAction,
  getChatAction,
  getCreditsAction,
  listChatsAction,
  retryGenerationAction,
  selectVariationAction,
  sendPromptAction,
  updateAdCopyAction,
  updateAspectRatioAction,
  updateHeadlineAction,
} from "@/lib/actions/studio";
import type { BillingSummary } from "@/lib/entitlements";
import type { HeadlineStyle } from "@/lib/headline-styles";
import type {
  AspectRatio,
  CreateChatInput,
  SendPromptInput,
  StudioChat,
  StudioRepository,
} from "./studio";

/**
 * Client-side StudioRepository backed by authenticated Server Actions and Postgres.
 */
export function createDbStudioRepository(): StudioRepository {
  return {
    async listChats(): Promise<StudioChat[]> {
      return listChatsAction();
    },

    async getChat(chatId: string): Promise<StudioChat | null> {
      return getChatAction(chatId);
    },

    async createChat(input?: CreateChatInput): Promise<StudioChat> {
      return createChatAction(input);
    },

    async deleteChat(chatId: string): Promise<void> {
      await deleteChatAction(chatId);
    },

    async sendPrompt(input: SendPromptInput): Promise<StudioChat> {
      return sendPromptAction(input);
    },

    async completeSimulatedGeneration(chatId: string): Promise<StudioChat> {
      const chat = await getChatAction(chatId);
      if (!chat) {
        throw new Error("Chat not found");
      }
      return chat;
    },

    async selectVariation(chatId: string, assetId: string): Promise<StudioChat> {
      return selectVariationAction({ chatId, assetId });
    },

    async updateHeadline(
      chatId: string,
      headline: string,
      headlineStyle?: HeadlineStyle
    ): Promise<StudioChat> {
      return updateHeadlineAction({ chatId, headline, headlineStyle });
    },

    async updateAdCopy(
      chatId: string,
      input: {
        headline: string;
        subheadline: string;
        ctaText: string;
        headlineStyle?: HeadlineStyle;
        showBrandLogo: boolean;
      }
    ): Promise<StudioChat> {
      return updateAdCopyAction({ chatId, ...input });
    },

    async updateAspectRatio(
      chatId: string,
      aspectRatio: AspectRatio
    ): Promise<StudioChat> {
      return updateAspectRatioAction({ chatId, aspectRatio });
    },

    async retryGeneration(chatId: string): Promise<StudioChat> {
      return retryGenerationAction({ chatId });
    },

    async retryVariation(
      chatId: string,
      generationId: string
    ): Promise<StudioChat> {
      return retryGenerationAction({ chatId, generationId });
    },

    async setChatStatus(chatId: string): Promise<StudioChat> {
      const chat = await getChatAction(chatId);
      if (!chat) {
        throw new Error("Chat not found");
      }
      return chat;
    },

    async getCredits(): Promise<number> {
      return getCreditsAction();
    },

    async getBillingSummary(): Promise<BillingSummary> {
      return getBillingSummaryAction();
    },
  };
}
