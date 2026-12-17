import prisma from "../prisma/client.js";
import { createUserEmbedding } from "../utils/aiEmbedding.js";

export const generateEmbeddingsForAllUsers = async () => {
  const users = await prisma.user.findMany({
    include: {
      astrologicalProfile: true,
      preferences: true,
      Lifestyle: {
        include: { hobbies: true, interests: true, activities: true },
      },
    },
  });

  for (const user of users) {
    if (!user.embedding) {
      const emb = await createUserEmbedding(user);
      await prisma.user.update({
        where: { id: user.id },
        data: { embedding: emb },
      });
    }
  }
};
