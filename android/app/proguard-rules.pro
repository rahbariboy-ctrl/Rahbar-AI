# Keep Retrofit & Gson DTOs intact under R8 minification
-keepattributes Signature
-keepattributes *Annotation*
-keep class com.rahbar.ai.data.model.** { *; }
-keepclassmembers class com.rahbar.ai.data.model.** { *; }
-dontwarn retrofit2.**
-keep interface com.rahbar.ai.core.network.RahbarApiService { *; }
