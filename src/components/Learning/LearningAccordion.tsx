import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";

import UIButton from "@/UI/Elements/Button";
import { useEffect, useState } from "react";
import { useGenerateR3FactorMutation } from "@/service/learningVerification";
import { BookOpen, CheckCircle2, Network } from "lucide-react";
import R3FactorDialog from "@/components/L3_R3FactorDialog";
import { REQUIRE_TWO_FAILED_VERIFICATION_ATTEMPTS } from "@/config/r3ButtonVisibility";

import ExplanationSection
from "./ExplanationSection";

import YoutubeSection
from "./YoutubeSection";

import PdfViewer
from "./PdfViewer";

import LearningVideoPlayer
from "./LearningVideoPlayer";


interface Props {

    question:any;
    paperId:string;

    openAccordion:string;

    setOpenAccordion:(v:string)=>void;

    handleLearning:any;

    loadingLearning:boolean;

    fetchingLearning:boolean;

    waitingForExplanation:boolean;

    learningData:any;

    browserVideos:any[];

    browserPdfs:any[];

    loadingResources:boolean;

    iframeReady:boolean;

    setIframeReady:any;

    selectedVideo:string|null;

    setSelectedVideo:any;

    setPlayingVideo:any;

    videoPlayerRef:any;

    explanationLoading:boolean;

    completedQuestions:any;

    failedVerificationAttempts?: number;

    setVerificationOpen:any;

    setVerificationQuestion:any;

    resourceCache?:any;

    loadBrowserResources?:any;

}


export default function LearningAccordion({

    question,
    paperId,

    openAccordion,

    setOpenAccordion,

    handleLearning,

    loadingLearning,

    fetchingLearning,

    waitingForExplanation,

    learningData,

    browserVideos,

    browserPdfs,

    loadingResources,

    iframeReady,

    setIframeReady,

    selectedVideo,

    setSelectedVideo,

    setPlayingVideo,

    videoPlayerRef,

    explanationLoading,

    completedQuestions,

    failedVerificationAttempts = 0,

    setVerificationOpen,
    
    setVerificationQuestion,

    resourceCache,

    loadBrowserResources,

}:Props){
const [r3Open, setR3Open] = useState(false);
const [r3Data, setR3Data] = useState<any>(null);
const [r3Error, setR3Error] = useState("");
const [generateR3, { isLoading: r3Loading }] = useGenerateR3FactorMutation();
const [loadSavedR3] = useGenerateR3FactorMutation();

// Only the original/front-line Primary Factors determine the Learning Page button.
const isFrontlineFactorVerified = (factor: any): boolean => {
    const total = Number(factor?.totalQuestions ?? 3);
    const score = Number(factor?.score ?? 0);
    const history = Array.isArray(factor?.attemptHistory) ? factor.attemptHistory : [];
    const latestAttempt = history.length ? history[history.length - 1] : null;
    return factor?.ownVerified === true ||
        (total === 3 && score === 3) ||
        (Number(latestAttempt?.score) === 3 && Number(latestAttempt?.totalQuestions ?? 3) === 3);
};

const r3Verified = (() => {
    const frontline = Array.isArray(r3Data?.factors) ? r3Data.factors : [];
    return frontline.length > 0 && frontline.every(isFrontlineFactorVerified);
})();

// Load saved R3 progress when the Learning Page/question opens, rather than
// waiting for the learner to open and close the R3 dashboard.
useEffect(() => {
    const currentPaperId = String(paperId || "").trim();
    const currentQuestionNumber = Number(question?.questionNumber);
    if (!currentPaperId || !Number.isInteger(currentQuestionNumber) || currentQuestionNumber < 1) {
        setR3Data(null);
        return;
    }
    let cancelled = false;
    loadSavedR3({
        paperId: currentPaperId,
        questionId: String(currentQuestionNumber),
        questionNumber: currentQuestionNumber,
    }).unwrap().then((response: any) => {
        if (!cancelled) setR3Data(response?.data || response);
    }).catch((err: any) => {
        // Keep the Learning Page usable if no R3 structure exists yet.
        console.debug("Saved R3 status is not available yet:", err);
    });
    return () => { cancelled = true; };
}, [paperId, question?.questionNumber, loadSavedR3]);

// Trigger generation directly from the student's button click. This avoids
// relying on a dialog lifecycle effect to start the API request.
const handleOpenR3 = async () => {
    const currentPaperId = String(paperId || "").trim();
    const currentQuestionNumber = Number(question?.questionNumber);
    if (!currentPaperId || !Number.isInteger(currentQuestionNumber) || currentQuestionNumber < 1) {
        setR3Data(null);
        setR3Error("Question reference is missing. Please close and reopen this question.");
        setR3Open(true);
        return;
    }

    setR3Open(true);
    setR3Data(null);
    setR3Error("");
    try {
        const response: any = await generateR3({
            paperId: currentPaperId,
            questionId: String(currentQuestionNumber),
            questionNumber: currentQuestionNumber,
        }).unwrap();
        setR3Data(response?.data || response);
    } catch (err: any) {
        console.error("R3 Factor generation failed:", err);
        setR3Error(
            err?.data?.message || err?.data?.error || err?.error || err?.message ||
            "Unable to generate R3 Factor. Please try again."
        );
    }
};

// Refresh the existing R3 tree after a verification result. The backend's
// getOrGenerate endpoint returns the saved tree plus freshly calculated
// per-user progress; it does not regenerate an existing R3 structure.
const refreshR3Progress = async () => {
    const currentPaperId = String(paperId || "").trim();
    const currentQuestionNumber = Number(question?.questionNumber);
    if (!currentPaperId || !Number.isInteger(currentQuestionNumber) || currentQuestionNumber < 1) return;

    const response: any = await generateR3({
        paperId: currentPaperId,
        questionId: String(currentQuestionNumber),
        questionNumber: currentQuestionNumber,
    }).unwrap();
    setR3Data(response?.data || response);
};

// Merge an expanded factor's children into the current R3 tree without
// regenerating the original R3 structure or clearing the open dialog.
const handleR3Expanded = (factorId: string, children: any[], terminal = false) => {
    setR3Data((previous: any) => {
        if (!previous) return previous;
        const mergeChildren = (factors: any[] = []): any[] => factors.map((factor) => {
            if (factor.factorId === factorId) return { ...factor, children, terminal, expansionStatus: terminal ? "terminal" : "expanded" };
            if (Array.isArray(factor.children) && factor.children.length) {
                return { ...factor, children: mergeChildren(factor.children) };
            }
            return factor;
        });
        return { ...previous, factors: mergeChildren(previous.factors || []) };
    });
};

// When enabled, require two submitted failed 3-question attempts.
// Turning the switch off restores the previous always-visible behavior.
const showR3Button =
    !REQUIRE_TWO_FAILED_VERIFICATION_ATTEMPTS ||
    failedVerificationAttempts >= 2;

return(

<Accordion

type="single"

collapsible

value={openAccordion}

onValueChange={(value) => {

    setOpenAccordion(value);

    if (value) {

        handleLearning(
            question,
            value
        );

    }

}}

className="mt-4"

>

<AccordionItem

value={`question-${question.questionNumber}`}

className="border-none"

>

<AccordionTrigger

className="

text-sm

font-semibold

text-blue-600

hover:text-blue-800

hover:no-underline

py-2

justify-start

gap-2

"

disabled={

(loadingLearning||fetchingLearning)

}

>

{(loadingLearning||fetchingLearning)?(

<>

<div

className="

animate-spin

rounded-full

h-4

w-4

border-b-2

border-blue-600

"

/>

<span>

Loading Learning Content...

</span>

</>

):(

<>

<BookOpen size={16}/>

<span>

Learning Content

</span>

</>

)}

</AccordionTrigger>

<AccordionContent>


{waitingForExplanation ||
!learningData?.data ? (

<div className="py-10 text-center">

<div

className="

animate-spin

rounded-full

h-10

w-10

border-b-2

border-blue-600

mx-auto

"

/>

<h3

className="

mt-4

font-semibold

text-blue-700

"

>

Explanation Loading...

</h3>

<p

className="

text-gray-500

mt-2

"

>

Please wait...

</p>

</div>

):(

<div className="space-y-6">

    <ExplanationSection

        explanation={
            learningData?.data?.explanation ??
            ""
        }

        loading={
            explanationLoading
        }

    />

            {/* ===========================================================
        VIDEO PLAYER
        false = Hide
        true  = Show
    =========================================================== */}

    {false && (
        <LearningVideoPlayer
            selectedVideo={selectedVideo}
            iframeReady={iframeReady}
            setIframeReady={setIframeReady}
            videoPlayerRef={videoPlayerRef}
        />
    )}

    {/* ===========================================================
        YOUTUBE VIDEO LIST
        false = Hide
        true  = Show
    =========================================================== */}

    {false && (
        <YoutubeSection
            videos={browserVideos}
            selectedVideo={selectedVideo}
            onPlay={(video) => {
                setIframeReady(false);
                setSelectedVideo(video.videoId);
                setPlayingVideo(video);

                setTimeout(() => {
                    videoPlayerRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                    });
                }, 150);
            }}
        />
    )}

    {/* ===========================================================
        PDF SECTION
        false = Hide
        true  = Show
    =========================================================== */}

    {false && (
        <PdfViewer
            pdfs={browserPdfs}
        />
    )}


    


{!waitingForExplanation && (
  <>
    <div className="pt-3 flex flex-wrap gap-2">

        <UIButton
          variant="sky"
          className="w-full md:w-auto"
          onClick={() => {
            setVerificationQuestion(question);
            setVerificationOpen(true);
          }}
        >
          Check Understanding
        </UIButton>

        {showR3Button && (
          <UIButton
            variant="secondary"
            className={`w-full md:w-auto ${r3Verified ? "!bg-green-100 !text-green-800 !border !border-green-300 hover:!bg-green-200" : ""}`}
            onClick={handleOpenR3}
            disabled={r3Loading}
          >
            {r3Verified ? <CheckCircle2 size={16} className="mr-2 text-green-700" /> : <Network size={16} className="mr-2" />}
            {r3Loading ? "Analysing..." : r3Verified ? "R3 Factor · Verified" : "R3 Factor"}
          </UIButton>
        )}

    </div>

    <R3FactorDialog
      open={r3Open}
      onClose={() => setR3Open(false)}
      paperId={paperId}
      questionId={String(question?.questionNumber ?? "")}
      questionNumber={Number(question?.questionNumber)}
      data={r3Data}
      isGenerating={r3Loading}
      error={r3Error}
      onRetry={handleOpenR3}
      onExpanded={handleR3Expanded}
      onProgressUpdated={refreshR3Progress}
    />
  </>
)}

{false && loadingResources && (

<div
    className="
    rounded-xl
    border
    bg-blue-50
    p-4
    text-center
    "
>

    <div
        className="
        animate-spin
        rounded-full
        h-8
        w-8
        border-b-2
        border-blue-600
        mx-auto
        "
    />

    <p className="mt-3">
        Searching Videos & PDFs...
    </p>

</div>

)}


{completedQuestions?.[question.questionNumber] && (

<div

className="

rounded-lg

bg-green-100

text-green-700

px-3

py-2

text-sm

"

>

Learning Completed

</div>

)}
    </div>

)}

</AccordionContent>

</AccordionItem>

</Accordion>

);

}
    


