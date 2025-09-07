import { motion, AnimatePresence } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Loader2, X } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import Lenis from 'lenis';
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

interface AnalysisPreviewProps {
  isOpen: boolean;
  repoName?: string;
  onClose: () => void;
  onAnalysisComplete?: () => void;
  inline?: boolean;
}

const analysisList = [
  "Analyzing your repository structure...",
  "Discovering project metadata and dependencies...",
  "Identifying programming languages in your codebase..."
];

export function AnalysisPreview({ isOpen, repoName, onClose, onAnalysisComplete, inline = false }: AnalysisPreviewProps) {
  const { githubToken } = useAuth();
  const [currentFile, setCurrentFile] = useState<string>("");
  const [isAnalyzing, setIsAnalyzing] = useState(true);
  const [analysisComplete, setAnalysisComplete] = useState(false);
  const [visibleItems, setVisibleItems] = useState<string[]>([]);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [shouldScroll, setShouldScroll] = useState(false);
  const lenisRef = useRef<Lenis | null>(null);

  // Initialize Lenis
  useEffect(() => {
    if (scrollContainerRef.current) {
      lenisRef.current = new Lenis({
        wrapper: scrollContainerRef.current,
        content: scrollContainerRef.current.querySelector('.scroll-content') as HTMLElement,
        duration: 2,
        orientation: 'vertical',
        smoothWheel: true,
        wheelMultiplier: 1,
        touchMultiplier: 2,
        infinite: false,
      });

      // RAF for Lenis
      function raf(time: number) {
        lenisRef.current?.raf(time);
        requestAnimationFrame(raf);
      }
      requestAnimationFrame(raf);
    }

    return () => {
      lenisRef.current?.destroy();
    };
  }, []);

  // Smooth scroll to bottom when shouldScroll is true
  useEffect(() => {
    if (shouldScroll && scrollContainerRef.current) {
      const scrollContainer = scrollContainerRef.current;
      const targetScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
      
      const baseDuration = 3;
      const durationPerItem = 0.3;
      const duration = Math.min(baseDuration + (visibleItems.length * durationPerItem), 10); // Cap at 10 seconds
      
      lenisRef.current?.scrollTo(targetScroll, {
        immediate: false,
        duration: duration,
      });
      
      setShouldScroll(false);
    }
  }, [shouldScroll, visibleItems.length]);

  useEffect(() => {
    if (!isOpen || !repoName) return;

    const analyzeFiles = async () => {
      try {
        setCurrentFile("");
        setAnalysisComplete(false);
        setIsAnalyzing(true);
        setVisibleItems([]);

        // Get repository contents from GitHub API
        const owner = repoName.split('/')[0];
        const repo = repoName.split('/')[1];
        
        // Prepare headers for GitHub API
        const headers: HeadersInit = {
          'Accept': 'application/vnd.github.v3+json'
        };
        if (githubToken) {
          headers['Authorization'] = `Bearer ${githubToken}`;
        }

        const response = await fetch(
          `https://api.github.com/repos/${owner}/${repo}/git/trees/main?recursive=1`,
          { headers }
        );

        if (!response.ok) {
          if (response.status === 403) {
            const resetTime = response.headers.get('X-RateLimit-Reset');
            if (resetTime) {
              const waitTime = Math.ceil((parseInt(resetTime) * 1000 - Date.now()) / 1000);
              toast.error(`Rate limit reached. Please try again in ${waitTime} seconds.`);
            } else {
              toast.error('Rate limit reached. Please try again in 30 seconds.');
            }
            throw new Error('Rate limit exceeded');
          }
          throw new Error('Failed to fetch repository data');
        }

        const data = await response.json();
        
        const files = data.tree
          .filter((item: any) => {
            // Filter out dot files and media files
            const fileName = item.path;
            const isMediaFile = /\.(jpg|jpeg|png|gif|ico|svg|mp4|webm|ogg|mp3|wav|pdf)$/i.test(fileName);
            const isDotFile = /^\./.test(fileName.split('/').pop() || '');
            return item.type === 'blob' && !isMediaFile && !isDotFile;
          })
          .map((item: any) => item.path);

        // Initial delay before starting
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Add all analysis steps
        const allItems = [
          ...analysisList,
          ...files.map(file => `Reviewing file: ${file}`)
        ];

        // Set all items at once
        setVisibleItems(allItems);
        // Trigger scroll after items are added
        setTimeout(() => {
          setShouldScroll(true);
        }, 500); // Small delay to ensure items are rendered

        setIsAnalyzing(false);
        setAnalysisComplete(true);
      } catch (error) {
        console.error('Error analyzing repository:', error);
        if (!(error instanceof Error) || error.message !== 'Rate limit exceeded') {
          toast.error('Error analyzing repository. Please try again.');
        }
        setIsAnalyzing(false);
      }
    };

    analyzeFiles();
  }, [isOpen, repoName, githubToken]);

  // Effect to handle scroll completion
  useEffect(() => {
    if (analysisComplete && visibleItems.length > 0) {
      // Wait for the scroll animation to complete
      const scrollDuration = Math.min(3 + (visibleItems.length * 0.3), 10) * 1000; // Convert to milliseconds
      const timer = setTimeout(() => {
        onAnalysisComplete?.();
      }, scrollDuration + 500); // Add 500ms buffer

      return () => clearTimeout(timer);
    }
  }, [analysisComplete, visibleItems.length, onAnalysisComplete]);

  const content = (
    <div className={inline ? "w-full max-w-[600px]" : "w-[600px] h-[500px]"}>
      <Card className={`bg-surface-elevated border-border-subtle relative flex flex-col ${inline ? "h-[400px]" : "h-full"}`}>
        {analysisComplete && !inline && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-4 top-4"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
        
        <div className="flex flex-col h-full p-8">
          <div className="text-center flex-none">
            <Loader2 className={`h-8 w-8 mx-auto mb-4 ${isAnalyzing ? 'animate-spin' : ''} text-primary`} />
            <h3 className="text-lg font-semibold mb-2">Analyzing Repository</h3>
            <p className="text-muted-foreground mb-6">
              Scanning {repoName} for project details...
            </p>
          </div>
          
          <div className="flex-1 relative min-h-0">
            {/* Top gradient overlay */}
            <div className="absolute top-0 left-0 right-0 h-12 bg-gradient-to-b from-surface-elevated to-transparent z-10 pointer-events-none" />
            
            {/* Content area */}
            <div 
              ref={scrollContainerRef}
              className="h-full overflow-y-auto overflow-x-hidden space-y-2 text-left px-1 scrollbar-none"
              style={{
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                WebkitOverflowScrolling: 'touch'
              }}
            >
              <motion.div
                initial="hidden"
                animate="visible"
                variants={{
                  hidden: { opacity: 0 },
                  visible: {
                    opacity: 1,
                    transition: {
                      staggerChildren: 0.3
                    }
                  }
                }}
                className="scroll-content space-y-2"
              >
                {visibleItems.map((item, index) => (
                  <motion.div
                    key={`${item}-${index}`}
                    variants={{
                      hidden: { opacity: 0, y: 5 },
                      visible: { opacity: 1, y: 0 }
                    }}
                    className={`text-sm ${item.startsWith('Reviewing') ? 'text-muted-foreground' : 'text-primary font-medium'}`}
                  >
                    {item}
                  </motion.div>
                ))}
              </motion.div>
            </div>

            {/* Bottom gradient overlay */}
            <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-surface-elevated to-transparent pointer-events-none" />
          </div>

          {analysisComplete && !inline && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-6 text-sm text-primary flex-none"
            >
              Analysis complete. Click the X to close.
            </motion.div>
          )}
        </div>
      </Card>
    </div>
  );

  if (inline) {
    return isOpen ? content : null;
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center"
        >
          {content}
        </motion.div>
      )}
    </AnimatePresence>
  );
} 