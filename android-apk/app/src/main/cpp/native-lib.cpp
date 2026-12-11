// پل JNI به Node.js (nodejs-mobile). Node در یک رشته جدا اجرا می‌شود و فقط یک بار در هر فرایند می‌تواند شروع شود.
#include <jni.h>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <pthread.h>
#include <unistd.h>
#include <android/log.h>
#include "node.h"

static const char* TAG = "BOURSE-NODE";
static int pipe_out[2];

static void* pump(void*) {
    char buf[2048]; ssize_t n;
    while ((n = read(pipe_out[0], buf, sizeof buf - 1)) > 0) {
        if (buf[n - 1] == '\n') --n;
        buf[n] = 0;
        __android_log_write(ANDROID_LOG_INFO, TAG, buf);
    }
    return nullptr;
}

static void redirect_output() {
    setvbuf(stdout, nullptr, _IONBF, 0);
    setvbuf(stderr, nullptr, _IONBF, 0);
    if (pipe(pipe_out) != 0) return;
    dup2(pipe_out[1], STDOUT_FILENO);
    dup2(pipe_out[1], STDERR_FILENO);
    pthread_t t;
    if (pthread_create(&t, nullptr, pump, nullptr) == 0) pthread_detach(t);
}

extern "C" JNIEXPORT void JNICALL
Java_ir_bourseyar_app_NodeBridge_setEnv(JNIEnv* env, jclass, jstring k, jstring v) {
    const char* ck = env->GetStringUTFChars(k, nullptr);
    const char* cv = env->GetStringUTFChars(v, nullptr);
    setenv(ck, cv, 1);
    env->ReleaseStringUTFChars(k, ck);
    env->ReleaseStringUTFChars(v, cv);
}

// آرگومان‌ها باید در یک بلوک حافظه پیوسته باشند (نیاز libuv)
extern "C" JNIEXPORT jint JNICALL
Java_ir_bourseyar_app_NodeBridge_start(JNIEnv* env, jclass, jobjectArray arguments) {
    jsize argc = env->GetArrayLength(arguments);
    std::vector<std::string> parts;
    size_t total = 0;
    for (jsize i = 0; i < argc; i++) {
        jstring s = (jstring)env->GetObjectArrayElement(arguments, i);
        const char* c = env->GetStringUTFChars(s, nullptr);
        parts.emplace_back(c);
        env->ReleaseStringUTFChars(s, c);
        env->DeleteLocalRef(s);
        total += parts.back().size() + 1;
    }
    char* block = (char*)calloc(total + 1, 1);
    std::vector<char*> argv(argc + 1, nullptr);
    char* p = block;
    for (jsize i = 0; i < argc; i++) {
        memcpy(p, parts[i].c_str(), parts[i].size());
        argv[i] = p;
        p += parts[i].size() + 1;
    }
    redirect_output();
    return (jint)node::Start((int)argc, argv.data());
}
