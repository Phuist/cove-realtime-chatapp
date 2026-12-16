import { getApiErrorMessage } from '../../../lib/apiError';
import { useState, useRef, useEffect } from 'react';
import { Send, ImagePlus, X, FileText, Loader2, Smile } from 'lucide-react';
import { getSocket } from '../../../lib/socket';
import { sendMessageApi, uploadFileApi, type MessageItem } from '../api';
import { useChatStore } from '../../../store/chatStore';
import { useAuthStore } from '../../../store/authStore';
import { EmojiPicker } from './EmojiPicker';
import { toast } from 'sonner';

interface MessageInputProps {
  conversationId: string;
}

type SendResponse = { status: 'ok'; message: MessageItem } | { status: 'error'; message: string };

export const MessageInput = ({ conversationId }: MessageInputProps) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedFile = useRef<{ file: File; session: number; data: Awaited<ReturnType<typeof uploadFileApi>>['data'] } | null>(null);
  const submissionPending = useRef(false);

  const { addMessage } = useChatStore();
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSelectEmoji = (emoji: string) => {
    setText((prev) => prev + emoji);
  };

  const handleTyping = () => {
    const socket = getSocket();
    if (!socket) return;

    socket.emit('typing:start', { conversationId });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', { conversationId });
    }, 1500);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || submissionPending.current) return;

    if (file.size > 25 * 1024 * 1024) {
      toast.error('Dung lượng tập tin tối đa 25MB');
      return;
    }

    uploadedFile.current = null;
    setAttachedFile(file);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        setFilePreviewUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    } else {
      setFilePreviewUrl(null);
    }
  };

  const removeAttachedFile = () => {
    uploadedFile.current = null;
    setAttachedFile(null);
    setFilePreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if ((!text.trim() && !attachedFile) || submissionPending.current) return;

    const contentToSend = text.trim();
    const currentFile = attachedFile;
    const session = useAuthStore.getState().sessionVersion;
    const canApply = () => session === useAuthStore.getState().sessionVersion &&
      useChatStore.getState().activeConversation?._id === conversationId;

    submissionPending.current = true;
    setSending(true);

    // Stop typing indicator when sent
    const socket = getSocket();
    if (socket) {
      socket.emit('typing:stop', { conversationId });
    }

    try {
      let type: 'text' | 'image' | 'file' = 'text';
      let mediaUrl = '';
      if (currentFile) {
        const cachedUpload = uploadedFile.current;
        const attachment = cachedUpload?.file === currentFile && cachedUpload.session === session
          ? cachedUpload.data
          : await uploadFileApi(currentFile, 'message').then(({ data }) => data);
        if (!canApply()) return;
        uploadedFile.current = { file: currentFile, session, data: attachment };
        mediaUrl = attachment.mediaId;
        type = attachment.type;
      }

      const payload = { content: contentToSend, type, mediaUrl };
      let message: MessageItem;
      if (socket && socket.connected) {
        const response: SendResponse = await socket.timeout(15_000)
          .emitWithAck('message:send', { conversationId, ...payload })
          .catch(() => ({ status: 'error', message: 'Chưa nhận được xác nhận gửi. Hãy kiểm tra cuộc trò chuyện trước khi thử lại.' }));
        if (response.status === 'error') {
          if (canApply()) toast.error(response.message);
          return;
        }
        message = response.message;
      } else {
        const res = await sendMessageApi(conversationId, payload);
        message = res.data.message;
      }

      if (!canApply()) return;
      addMessage(conversationId, message);
      setText((current) => current.trim() === contentToSend ? '' : current);
      if (currentFile) removeAttachedFile();
    } catch (err) {
      if (canApply()) toast.error(getApiErrorMessage(err, 'Lỗi khi gửi tin nhắn'));
    } finally {
      submissionPending.current = false;
      setSending(false);
    }
  };

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="flex flex-col bg-card border-t border-border flex-none select-none">
      {/* File Attachment Preview Banner */}
      {attachedFile && (
        <div className="px-4 py-2 bg-muted/30 border-b border-border/50 flex items-center justify-between animate-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center gap-3 min-w-0">
            {filePreviewUrl ? (
              <img
                src={filePreviewUrl}
                alt="Preview"
                className="w-12 h-12 rounded-lg object-cover border border-border shadow-xs"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                <FileText className="w-5 h-5" />
              </div>
            )}

            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">
                {attachedFile.name}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {formatFileSize(attachedFile.size)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={removeAttachedFile}
            disabled={sending}
            className="p-1 rounded-full text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Input Form Bar */}
      <form onSubmit={handleSend} className="cove-composer mx-4 my-3 flex flex-wrap items-center gap-1 rounded-xl border border-border bg-background p-2 sm:mx-6">
        <input
          ref={fileInputRef}
          type="file"
          disabled={sending}
          onChange={handleFileChange}
          className="hidden"
          id="message-file-attachment"
        />

        <label
          htmlFor="message-file-attachment"
          className="p-2 text-muted-foreground hover:text-primary rounded-full hover:bg-muted transition-colors cursor-pointer"
          title="Đính kèm tập tin/ảnh"
        >
          <ImagePlus className="w-5 h-5" />
        </label>

        <input
          type="text"
          placeholder={attachedFile ? 'Thêm chú thích...' : 'Nhập tin nhắn...'}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            handleTyping();
          }}
          aria-label="Nội dung tin nhắn"
          className="order-first h-10 basis-full rounded-lg bg-transparent px-2 text-sm text-foreground placeholder:text-muted-foreground outline-none"
        />

        {/* Emoji Picker Button */}
        <button
          type="button"
          onClick={() => setIsEmojiPickerOpen((prev) => !prev)}
          className={`p-2 rounded-full transition-colors emoji-toggle-btn ${
            isEmojiPickerOpen
              ? 'text-primary bg-primary/10'
              : 'text-muted-foreground hover:text-primary hover:bg-muted'
          }`}
          title="Chọn biểu cảm Emoji"
        >
          <Smile className="w-5 h-5" />
        </button>

        {/* Emoji Picker Popover */}
        <EmojiPicker
          isOpen={isEmojiPickerOpen}
          onClose={() => setIsEmojiPickerOpen(false)}
          onSelectEmoji={handleSelectEmoji}
        />

        <button
          type="submit"
          disabled={(!text.trim() && !attachedFile) || sending}
          className="ml-auto flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          title="Gửi tin nhắn"
        >
          <span>Gửi tin nhắn</span>
          {sending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </form>
    </div>
  );
};
