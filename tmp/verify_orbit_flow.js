import prisma from "../src/prisma/client.js";
import { getUserMatches, revealCandidateProfile, connectWithResponse } from "../src/controllers/match.controller.js";
import { sendMessage } from "../src/controllers/chat.controller.js";

// Mock request and response
const mockRes = () => {
  const res = {};
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => { res.data = data; return res; };
  return res;
};

async function verifyFlow() {
  console.log("--- Verifying Soul Ties Orbit Flow ---");

  // 1. Get a test user
  const user = await prisma.user.findFirst({
    include: { astrologicalProfile: true }
  });
  if (!user) {
    console.error("No users found in database. Please run migrations/seeders.");
    return;
  }
  console.log(`Testing with User: ${user.email}`);

  const req = { user: { id: user.id } };
  const res = mockRes();

  // 2. Fetch Orbit Matches
  console.log("\n1. Fetching Orbit Matches...");
  await getUserMatches(req, res);
  
  if (res.data && res.data.data) {
    const firstMatch = res.data.data[0];
    console.log(`Fetched ${res.data.data.length} matches.`);
    console.log("Check: Is it blurred?", firstMatch.isBlurred === true ? "PASS" : "FAIL");
    console.log("Check: Does it have orbit info?", firstMatch.orbit ? "PASS" : "FAIL");
    console.log("Check: Minimal profile info?", (firstMatch.suggestedUser.profile.bio === undefined) ? "PASS" : "FAIL");

    const candidateId = firstMatch.suggestedUser.id;

    // 3. Reveal Profile
    console.log("\n2. Revealing Candidate Profile...");
    const revealReq = { params: { candidateId } };
    const revealRes = mockRes();
    await revealCandidateProfile(revealReq, revealRes);

    if (revealRes.data && revealRes.data.data) {
      const revealed = revealRes.data.data;
      console.log("Check: Has bio?", revealed.profile.bio ? "PASS" : "FAIL");
      console.log("Check: Has prompt?", revealed.prompt ? "PASS" : "FAIL");
      console.log("Check: Has reveal message?", revealed.message === "Answer Question to Connect with User" ? "PASS" : "FAIL");

      // 4. Connect with Response
      console.log("\n3. Connecting with Response...");
      const connectReq = { 
        user: { id: user.id }, 
        body: { targetUserId: candidateId, response: "I love your energy!" } 
      };
      const connectRes = mockRes();
      await connectWithResponse(connectReq, connectRes);

      if (connectRes.data && connectRes.data.data) {
        console.log("Check: Match status is PENDING?", connectRes.data.data.match.status === "PENDING" ? "PASS" : "FAIL");

        // 5. Other user responds (Accept)
        console.log("\n4. Other user responds...");
        const replyReq = {
          user: { id: candidateId },
          body: { receiverId: user.id, message: "Thanks! yours too." }
        };
        const replyRes = mockRes();
        await sendMessage(replyReq, replyRes);

        // 6. Verify Match is CONNECTED
        const finalMatch = await prisma.match.findUnique({
          where: { userId_matchedUserId: { userId: user.id, matchedUserId: candidateId } }
        });
        console.log("Check: Final Match status is CONNECTED?", finalMatch.status === "CONNECTED" ? "PASS" : "FAIL");
      }
    }
  }

  process.exit(0);
}

verifyFlow().catch(err => {
  console.error(err);
  process.exit(1);
});
